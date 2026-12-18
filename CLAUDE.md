# CLAUDE.md — Care 1-to-1 Hours Tracker

Project memory for Claude Code / AI-assisted development. Read this first in every session. Full details live in `tech-stack.md` and `implementation-plan.md` — this file is the quick-reference source of truth for conventions and rules, not a replacement for them.

---

## What this project is

A mobile-first web app for care settings that replaces a spreadsheet-based process for planning, recording, and reporting **1-to-1 support hours** delivered to service users. Core cycle: manager plans a week → staff record what actually happened → system calculates totals → manager reviews → PDF report goes to commissioners/auditors.

One-sentence spec: *A mobile-friendly React/TypeScript and Bun/PostgreSQL application that replaces spreadsheet-based 1-to-1 support recording with a central system for planning, recording, calculating, monitoring and reporting care hours.*

---

## Stack (see `tech-stack.md` for full rationale)

- **Runtime:** Bun (everywhere — install, run, test, bundle)
- **Frontend:** React + TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod
- **Backend:** TypeScript on Bun, Hono (preferred) or Express
- **Database:** PostgreSQL — chosen over MongoDB because the data is a fixed relational hierarchy (`ServiceUser → WeekPlan → DayEntry`) with heavy aggregation/reporting needs and audit/compliance requirements. Do not suggest switching to MongoDB.
- **ORM:** Drizzle ORM + Drizzle Kit for migrations
- **PDF export:** @react-pdf/renderer (fallback: Puppeteer)
- **Testing:** `bun test` for unit + component tests (React Testing Library under a DOM env, e.g. happy-dom) — do not add Jest/Vitest. **Component tests are the default** and should cover most functionality; reserve end-to-end tests (Playwright) for the few flows that genuinely need a full stack (e.g. login→record→report, PDF download).
- **Monorepo layout:** Bun workspaces — `apps/client`, `apps/server`, `packages/shared` (shared Zod schemas + types)

---

## Data model

```
ServiceUser (id, name, address, contractedHours, active)
  └── WeekPlan (id, serviceUserId, weekCommencing, notes)
        └── DayEntry (id, weekPlanId, day, lineNumber, activity, description, timeAllocated, timeSpent, outcome)

WeekPlanTemplate (id, serviceUserId [unique], notes)  — one reusable planner per service user
  └── TemplateDayEntry (id, templateId, day, lineNumber, activity, description, timeAllocated)  — plan-time only (no timeSpent/outcome)

ShiftSession (id, staffId, homeId, startedAt, expiresAt, endedAt, endedById)
  — time-bound home access: ≤1 open row per staff; active = not ended AND expiresAt > now
Home (…, checkInSecret)  — server-only HMAC key for the rotating on-site check-in code; never serialised
HomeDisplayDevice (id, homeId, name, tokenHash, createdById, lastSeenAt, revokedAt)
  — a "work device": manager-paired check-in screen (NOT a user/role); its never-expiring token
    can only fetch the home's current code
StaffAssignment (id, staffId, serviceUserId, endsAt)  — direct link; lapses at endsAt unless renewed

ActivityType (id, name, active)  — standardised list, admin-maintained
User (id, name, role, passwordHash)  — role: STAFF | KEY_WORKER | MANAGER | AUDITOR
RefreshToken (id, userId, tokenHash, expiresAt, revokedAt)  — server-side, revocable
ComplianceSettings (id, greenMin, amberMin, redOverPct, ...)  — configurable 🟢/🟡/🔴 boundaries
AuditLog (who, what, from, to, timestamp)
CheckTemplate (id, name, scheduleKind DAILY|WEEKLY, scheduleDays, dueByTime, definition jsonb, version, active)
  └── CheckSubmission (id, templateId, homeId, dueDate, submittedById/Name, definition+answers snapshot,
        issueCount, late, storageKey | pdf)  — signed, immutable; ≤1 per (template, home, dueDate)

AuditorAccessRequest (id, auditorId, serviceUserId, status, reason, decidedById, decidedAt)
  — a manager-set audit grant: APPROVED = can audit, REVOKED = removed (PENDING/REJECTED are
    legacy from the old self-request flow); ≤1 open (pending/approved) row per pair
```

Rules to preserve when touching this model:
- `DayEntry` lines are Mon–Sun per `WeekPlan`, with ~4 lines/day as a sensible **default** (from original acceptance criteria) — not a hard limit. Staff/managers can add or remove lines as a real week requires; never enforce a fixed row count in the schema or UI.
- Activities are always selected from `ActivityType`, never free-typed — this is deliberate, for reporting consistency.
- `WeekPlanTemplate` is the reusable weekly planner a manager maintains once per service user; new `WeekPlan`s are **generated** from it (`POST /week-plan-templates/:serviceUserId/generate`) and then modified freely — generation copies template lines into a fresh week's `DayEntry`s. A template is planning-only (never carries `timeSpent`/`outcome`/`comment`). "Save as template" snapshots a week's planned lines back onto the template. Manual empty-plan creation stays as a fallback.
- `Outcome` (Completed / Partially completed / Refused / Missed / Cancelled / Other) is the **single authoritative** signal for whether support happened. Keyword detection on comments (missed/refused/declined/did not) is only a **prompt to review** — it nudges a manager to check the entry, never sets or overrides status. Surface it as a review hint (distinct, lower visual weight than `Outcome`), never as a status badge.

---

## Roles & permissions (enforce on backend, not just UI)

| Role | Can | Cannot |
|---|---|---|
| **STAFF** | View assigned plans, record time spent/comments/outcome | Change contracted hours, edit allocated time, manage service users, edit calculated totals |
| **KEY_WORKER** | Supervisory: everything STAFF can, but across **every** home and service user with no shift/check-in code needed (recording, house checks at any home), plus weekly planning (create/edit/duplicate week plans, templates, generate weeks), the house-checks review (all-homes overview + per-home week grid), the Reports page for all service users, and editing/(de)activating/deleting existing service users | Create service users; manage homes/users/assignments, edit check templates or settings; week plans older than the staff history window (use Reports) |
| **MANAGER** | Full CRUD on service users, week plans, activities; view summaries/reports | — |
| **AUDITOR** | Reports page only — for the service users a manager **assigned** them on their user form (GDPR: an auditor never lists or learns of any other service user) | Any write; any other read (dashboard, service users, homes, week plans, audit history, settings, or any list of service users) |

**Home access is shift-gated, and starting a shift needs proof of presence (GDPR).** Being assigned to a
home only makes STAFF *eligible*; they reach that home's service users (dashboard, week
plans, recording) only while they hold an active `ShiftSession` there. KEY_WORKER is exempt
(supervisory): `isAssignmentScoped` is STAFF-only, so key workers reach every home and service user
without a shift. Self-starting a shift needs the
home's **rotating 6-digit on-site check-in code** (TOTP-style HMAC of the server-only
`homes.checkInSecret`, `auth/check-in-code.ts`) shown on a manager-paired **work device**
(`HomeDisplayDevice`, public `/check-in-display` page, authenticated only by its own revocable
`X-Display-Token`, which can fetch the code and nothing else). A work device is deliberately not
a user role: "Make this a work device" on the home page stores the token on that device and signs
the manager out; `/login` on a device holding a token redirects to the code (`?manage` lets a
manager sign in); a 401 from the code endpoint (unpaired) clears the token. Wrong codes are audited
(SHIFT_CODE_FAILED) and lock out after `CHECK_IN_MAX_FAILURES`. A manager may start a shift for
someone (`POST /shifts/start-for`, audited with reason) when a screen isn't working. Shifts are audited
(SHIFT_START/SHIFT_END), capped at `SHIFT_MAX_HOURS` (default 12), and ended on logout/deactivation or
by a manager. Managers monitor live shifts on `/shifts` (and per home); "End & sign out"
(`POST /shifts/:id/terminate`) ends the shift AND revokes refresh tokens. No rota in v1.
Direct per-service-user assignments are **time-limited** (`staff_assignments.endsAt`, required on
assign, renewable, audited ASSIGN/UNASSIGN against the service user); expired links grant nothing.
STAFF/KEY_WORKER only open/record week plans from the current week back `STAFF_HISTORY_WEEKS`
(default 2) — `isWithinStaffWindow` in `week-plan.service.ts`, enforced in `getById`, the staff list
and `requireAssignment` (`isHistoryWindowed` in shared enums). KEY_WORKER *reports* cover every
service user, not windowed. Reach resolves centrally in `staff-assignment.service.ts`.

**House checks** (`/checks`, `/api/house-checks`): manager-editable check templates (seeded from the
paper forms by `db:seed-checks`) with ONE schedule for every home — daily, or weekly on chosen days,
optional same-day `dueByTime` (Europe/London). An occurrence stays open until the next scheduled
date; only the open one can be submitted (late after its day/due-by time; MISSED once the next
begins). STAFF complete checks only for their active-shift home (KEY_WORKER: any home); the server stamps the
signer's name, snapshots the definition and renders the PDF once (server-side @react-pdf,
`pdf/check-submission-document.tsx`) into R2 `house-checks/{homeId}/{id}.pdf` (bytea fallback).
`flagWhen` answers are "report to management" issues — highlighted, never notifications. No
edit/delete of submissions. AUDITOR has no access (home-level, not service-user records).
Managers (and key workers, minus template editing) review on `/checks`: an all-homes overview (`GET /house-checks/overview` — still to do,
missed and flagged in the last `CHECK_OVERVIEW_DAYS`; pure core in `check-occurrence.ts`), a
per-home week grid, and an on-screen view of each signed check (`/checks/submissions/:id`).

**Staff performance** (`/staff-performance`, `GET /api/staff-performance?from&to[&homeId]`, MANAGER
only): no rota, so responsibility is derived — a staff member is accountable for a home on every
London date their shift there covered. Records % = planned lines (activity or outcome set) of
service users whose *current* `homeId` is that home, recorded = `outcome` set; checks % = closed
occurrences due there (still-open ones skipped), done = submitted by anyone. Shared home-days
credit every staff member on shift. Only finished days (≤ yesterday) count. Pure core in
`services/staff-performance.ts`; weekly trend chart in `StaffTrendChart.tsx`.

**Reads of resident records are audited.** Every successful open of a week plan, evidence photo,
week report or period report writes a `VIEW` audit row (`recordView`, entityType SERVICE_USER,
field = WEEK_PLAN/PHOTO/WEEK_REPORT/PERIOD_REPORT) for every role. Managers see them under "Access
history" on the service user's page; the global `/audit` feed leaves VIEW rows out.

Every new API route must have explicit role middleware. Never rely on frontend hiding alone.

---

## Non-negotiable conventions

- **Layered backend:** Routes → Controllers → Services → Drizzle queries. Don't put business logic in route handlers.
- **Shared types:** Zod schemas live in `packages/shared` and are imported by both frontend and backend — never redefine the same shape twice.
- **Calculations are backend-owned:** delivered hours, remaining hours, and compliance status (🟢/🟡/🔴) are computed server-side and recalculated on every `DayEntry` write. The frontend displays, never derives, these values.
- **Compliance thresholds are configurable**, not hardcoded — original requirements didn't specify exact thresholds; treat them as a settings concern. There is a `ComplianceSettings` record (seeded with sensible defaults) that the compliance calculation reads at runtime; managers can adjust the 🟢/🟡/🔴 boundaries. Never inline threshold numbers in calculation code.
- **Auth uses short-lived access + refresh tokens.** Access JWTs are short-lived; a longer-lived refresh token (stored server-side so it can be revoked) issues new access tokens. Deactivating a user or logging out must invalidate their refresh token — a departed staff member's access ends promptly. See Phase 2 in `implementation-plan.md`.
- **Audit every tracked field change** (time spent, activity, outcome, contracted hours) — who/what/from/to/when. Audit log is append-only: no edit/delete route should ever exist for it.
- **Mobile-first for staff, table/grid for managers** — these are intentionally different UI patterns. Don't force one layout to serve both roles.
- **PDF report is purpose-built for print**, not a screenshot of the app screen.

---

## Current phase / where we are

See `implementation-plan.md` for the full 11-phase breakdown and milestones. Update this section as phases complete:

- [x] Phase 0 — Setup & foundations
- [x] Phase 1 — Data model & core schema
- [x] Phase 2 — Auth & roles
- [x] Phase 3 — Service user management
- [x] Phase 4 — Weekly planning
- [x] Phase 5 — Staff recording interface
- [x] Phase 6 — Calculations & compliance indicators
- [x] Phase 7 — Manager summary
- [x] Phase 8 — Commissioner PDF report
- [x] Phase 9 — Audit trail
- [x] Phase 10 — Auditor access & QA
- [ ] Phase 11 — Deployment

---

## MVP scope boundary

In scope for v1: auth, service user CRUD, weekly plans, activity dropdown + time tracking, auto calculations, staff recording UI, manager summary, one-page PDF report, basic audit fields.

**Explicitly out of scope for v1** — do not build unless asked: notifications/alerts, advanced analytics/trend dashboards, multi-home/organisation hierarchy, Teams/SharePoint integration. These are documented in the project summary as post-MVP; flag it if a request drifts into this territory rather than quietly implementing it.

---

## Commands (fill in once scaffolded)

```bash
bun install          # install all workspace deps
bun run dev           # run web + api concurrently
bun test              # run all unit/component tests (ignores e2e/*.e2e.ts)
bun run test:e2e      # Playwright full-stack e2e — needs a real env + Postgres, not the sandbox
bun run typecheck     # typecheck every workspace
bun run db:generate   # generate a versioned SQL migration from schema.ts
bun run db:migrate    # apply committed migrations (auditable; preferred over db:push)
bun run db:create-admin # create admin (random pw, printed once) + activities/compliance defaults (idempotent)
bun run db:seed-staff   # create staff logins from root staff-credentials.ods (random pw each, printed once; idempotent)
bun run db:seed-homes   # create homes from root homes.csv (name + one-line address + active; skips existing names)
bun run db:seed-checks  # create the starting house-check templates (house-check-defaults.ts; skips existing names)
```

Migration workflow is **generate → migrate → create-admin** (versioned SQL, not `db:push`) for an
auditable, reproducible schema history. `db:push` remains available for throwaway local
prototyping only.

---

## Related docs

- `tech-stack.md` — full stack decisions and rationale (esp. Postgres vs MongoDB)
- `implementation-plan.md` — phase-by-phase build plan with milestones
