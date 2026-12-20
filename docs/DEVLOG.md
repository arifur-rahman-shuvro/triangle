# ত্রিভুজ — Development log

## M1 Foundation (partial) — 2026-12-20/21

### Done and verified
- Next.js 16 app, TypeScript, Tailwind v4 (PostCSS), Noto Sans Bengali + Inter self-hosted via @fontsource (Google Fonts is not reachable from the build sandbox and self-hosting is better for privacy/offline anyway).
- Design tokens (light/dark/system), reduced-motion support, ত্রিভুজ logo mark + app icon, PWA manifest.
- Supabase (`trivuz`, eu-west-1) migrations 001–003 applied: profiles, user_roles, audit_log, RBAC helpers, RLS, column-level update grants, explicit table grants, locked-down function execute.
- Auth server actions (register/login/logout/reset-request), session-refresh proxy, `requireUser` / `requireStudent` / `requireRole` server guards.
- Onboarding (SSC/HSC, class, group, board, year, optional daily goal), student shell (bottom nav / sidebar), admin shell with server-side role gate, honest empty-state dashboard.

### Tests actually executed
- `tsc --noEmit`: pass. `next build`: pass. `eslint`: ran, no errors printed.
- Database security test (SQL, run in a rolled-back transaction with simulated `authenticated`/`anon` roles), 10/10 as expected: profile trigger; users see only their own profile; cannot edit others; cannot change own `status`; cannot grant themselves a role; cannot read audit_log; anon cannot read profiles or call role helpers.
- Supabase security advisors: remaining WARNs are the intentional `authenticated`-executable helpers (has_role, is_staff, my_roles, write_audit); they only expose the caller's own roles / are needed by RLS.

### NOT tested (honest list)
- Real browser registration/login/onboarding end to end: the sandbox cannot reach `*.supabase.co`, so the Next.js auth actions have not been run against the live project. Needs a run on a machine with network (`npm run dev`).
- No automated unit/e2e test suite yet (vitest installed, no tests written).
- No password-reset page for the emailed link yet; email confirmation behaviour depends on the Supabase Auth settings (check Authentication → Providers → Email).
- Phone OTP not configured (needs an SMS provider; costs money, so not enabled).

### Known issues / owner actions
- Supabase Auth settings are not changed by me (production auth settings need your approval). Decide whether "Confirm email" stays on.
- Bootstrap the first super admin manually: after registering, run in the Supabase SQL editor
  `insert into public.user_roles(user_id, role) select id, 'super_admin' from auth.users where email = 'YOUR_EMAIL';`
- `/app/practice`, `/app/mock`, `/app/progress`, `/app/profile` nav links exist but pages are not built yet (M3–M5).
- Onboarding lists (boards/groups) are temporary constants until M2 curriculum tables.

### Next milestone
M2: curriculum tables + versioning, question bank tables, admin curriculum manager and question editor, review workflow enforced in the database.
