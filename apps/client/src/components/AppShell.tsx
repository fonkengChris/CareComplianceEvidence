import {
  ChartLine,
  ClipboardCheck,
  Clock,
  ClipboardList,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ROLE_LABELS } from '../lib/roles';
import { storedDisplayToken } from '../lib/shifts';
import BrandLogo from './BrandLogo';
import InstallAppButton from './InstallAppButton';
import ThemeToggle from './ThemeToggle';
import { Button } from './ui/button';
import { cn } from '@/lib/utils';

/**
 * Authenticated app frame (Direction D): a forest-green sidebar rail + a sticky top bar above
 * the routed page. Mobile-first — the rail collapses into a slide-in drawer under a hamburger,
 * and becomes a fixed column at md+. Nav links shown by role are a convenience only; the server
 * enforces access regardless of what is rendered here.
 */

type NavItem = { to: string; label: string; icon: LucideIcon };

// Self-service profile/password page — every role has one.
const ACCOUNT: NavItem = { to: '/account', label: 'My account', icon: UserCog };

function navItems(role: string | undefined): NavItem[] {
  // Auditors only have the Reports page (scoped to the service users they're approved for).
  if (role === 'AUDITOR') return [{ to: '/reports', label: 'Reports', icon: FileText }, ACCOUNT];
  const items: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    // House checks: staff complete them on shift; managers review every home.
    { to: '/checks', label: 'Checks', icon: ClipboardCheck },
  ];
  // Key workers (supervisory) record like staff, plan weeks and read every service user's reports.
  if (role === 'KEY_WORKER') {
    items.push({ to: '/service-users', label: 'Service Users', icon: Users });
    items.push({ to: '/reports', label: 'Reports', icon: FileText });
  }
  if (role === 'MANAGER') {
    items.push({ to: '/service-users', label: 'Service Users', icon: Users });
    items.push({ to: '/homes', label: 'Homes', icon: Home });
    items.push({ to: '/shifts', label: 'Shifts', icon: Clock });
    items.push({ to: '/users', label: 'Users', icon: ClipboardList });
    items.push({ to: '/staff-performance', label: 'Performance', icon: ChartLine });
    items.push({ to: '/reports', label: 'Reports', icon: FileText });
    items.push({ to: '/audit', label: 'Audit', icon: ScrollText });
  }
  items.push(ACCOUNT);
  return items;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Someone signed in on a work device (check-in screen) — remind them not to leave it signed in.
  const [workDevice] = useState(() => storedDisplayToken() !== null);

  const links = navItems(user?.role);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen bg-muted/40 lg:grid lg:grid-cols-[16rem_1fr]">
      {/* Sidebar — a fixed rail at lg+, a slide-in drawer below it. */}
      <Sidebar links={links} drawerOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />

      {/* Backdrop for the mobile drawer. */}
      {drawerOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/60">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
              >
                <Menu className="size-5" />
              </Button>
              {/* Greeting for every role, on every page (the logo already names the product). */}
              {user ? (
                <div className="min-w-0 leading-tight">
                  <p className="truncate font-display text-base font-semibold tracking-tight sm:text-lg">
                    Welcome, {user.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</p>
                </div>
              ) : (
                <span className="font-display text-base font-semibold tracking-tight sm:text-lg">
                  Care Hours Tracker
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <InstallAppButton compact />
              <ThemeToggle />
              {user && (
                <NavLink
                  to="/account"
                  aria-label="My account"
                  className="hidden rounded-full hover:opacity-80 sm:block"
                >
                  <span className="grid size-9 place-items-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">
                    {initials(user.name)}
                  </span>
                </NavLink>
              )}
              <Button type="button" variant="outline" size="sm" onClick={() => logout()}>
                <LogOut className="size-4" />
                <span className="hidden sm:inline">Log out</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {workDevice && (
            <div
              role="status"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm"
            >
              <span>
                This is a work device. Sign out when you're done so it goes back to showing the
                check-in code.
              </span>
              <Button type="button" size="sm" onClick={() => logout()}>
                Sign out
              </Button>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Sidebar({
  links,
  drawerOpen,
  onClose,
}: {
  links: NavItem[];
  drawerOpen: boolean;
  onClose: () => void;
}) {
  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar text-sidebar-foreground transition-transform duration-200 ease-out lg:static lg:z-auto lg:translate-x-0',
        drawerOpen ? 'translate-x-0' : '-translate-x-full',
      )}
    >
      <div className="flex items-center justify-between gap-2 px-5 py-4">
        <NavLink to="/" aria-label="1:1 care records — home" className="flex items-center">
          {/* The sidebar is dark in both themes, so the clock ring and wordmark go white. */}
          <BrandLogo className="text-white" />
        </NavLink>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-white lg:hidden"
          aria-label="Close navigation"
          onClick={onClose}
        >
          <X className="size-5" />
        </Button>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3 py-2" aria-label="Main">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-sidebar-accent text-white'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white',
              )
            }
          >
            <Icon className="size-4.5 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="px-5 py-4 text-xs text-sidebar-muted">1-to-1 Hours Tracker</div>
    </aside>
  );
}
