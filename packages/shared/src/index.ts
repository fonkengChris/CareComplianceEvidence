/**
 * Public surface of `@care/shared`. The tsconfig path alias resolves `@care/shared`
 * to this file only, so every domain schema/type must be re-exported here. The
 * server imports schemas + types (validation); the client imports types only.
 */
export * from './enums';
export * from './health';
export * from './service-user';
export * from './week-plan';
export * from './week-plan-template';
export * from './day-entry';
export * from './day-entry-photo';
export * from './activity-type';
export * from './user';
export * from './home';
export * from './home-assignment';
export * from './shift';
export * from './auth';
export * from './compliance';
export * from './recording-guidance';
export * from './audit';
export * from './review-hint';
export * from './staff-assignment';
export * from './auditor-access';
export * from './summary';
export * from './report';
export * from './ai';
export * from './house-check';
export * from './staff-performance';
