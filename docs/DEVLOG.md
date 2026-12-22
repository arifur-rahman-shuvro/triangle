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

## M2 Academic content infrastructure (partial) — 2026-12-21

### Done
- Migrations 004 (curriculum + syllabus versioning, immutable published versions, clone/publish RPCs) and 005 (question bank, separate answer-key table, review workflow RPCs, duplicate detection, audit triggers, app_settings) applied to `trivuz`; files in `supabase/migrations/`.
- Admin UI: curriculum manager (versions, boards, subjects, papers, chapters, topics, verified flag, publish, clone), question list/search/filter, question editor with live student preview and KaTeX, per-option rationale, provenance rules, workflow buttons, review history, duplicate warnings, audit log viewer (super_admin).
- Cloudflare Workers deployment prepared via OpenNext (see docs/DEPLOY.md).

### Tests actually executed
- `tsc --noEmit`, `eslint`, `next build`, `opennextjs-cloudflare build`, `wrangler deploy --dry-run`: pass.
- DB workflow test in rolled-back transactions (17 checks): author cannot self-check/approve, plain editor cannot approve, reviewer approves+publishes, board/year only on exact board questions, students see nothing until the syllabus is published and never see answer keys, published syllabus is immutable, editing a live question resets it to draft, audit rows written, duplicate detection works on Bangla text. One check was a flaw in the test script itself, not the system.
- RPC JSON shapes used by the UI verified in SQL.

### NOT tested
- The admin screens in a real browser (sandbox cannot reach Supabase/Cloudflare). Server actions are type-checked but unexecuted against the live project.
- No Playwright/vitest suites yet.
- Not deployed.

### Not built yet in M2 (explicit)
- CSV bulk import, image/media upload for questions, official-source file attachments, syllabus version comparison view, question-to-new-version remapping tool, learning-outcome editing UI, edu_groups management UI.
- Student-facing curriculum browse (M3).

### Decision needed
- Independent review needs 3 people by default (`review.require_independent`). Solo operation: super_admin may switch it off via `set_app_setting` (audited); there is no UI toggle yet.

### JSON bulk import (added after M2) — 2026-12-21
- `/admin/questions/import`: paste or upload JSON (`[...]` or `{"questions":[...]}`, max 200 rows). Two steps: validate (saves nothing) then import. Rows are validated independently; chapters/topics/boards are resolved by name inside the chosen syllabus version; in-file and existing-bank duplicates (>=90% similar) are skipped unless allowed; everything goes through `save_question`, so imported questions are always drafts and all DB rules (provenance, options, key) still apply.
- Tests executed: vitest 7/7 on the parsing/validation rules (`tests/importSchema.test.ts`), tsc, eslint, next build.
- NOT executed: the server action against the live project (name→id resolution, duplicate lookup, saving). Treat the first real import as a test: run "validate" first with 2-3 rows.
- Not supported yet: images/media in import, topic auto-creation, updating existing questions by id.

## M3 — Student practice (2026-12-21)
Built: migration 006 (sessions, answers, bookmarks, reports, RPCs); /app/practice (start form from published syllabus, resume), session runner (server-checked answers, palette, bookmark, report), result page (sample-size guard: no % under 5 answers), dashboard from `my_activity` (real data only), /admin/reports inbox.
Nav now shows only built pages (mock/progress/profile return in M4–M5).
Executed: DB test in rolled-back transaction with simulated users — 22 checks pass (no key leak pre-answer, idempotent submit, invalid option / foreign question / other-student / post-completion rejected, direct table writes denied, duplicate open report blocked, staff-only report list, bookmarks private, wrong-mode, my_activity, syllabus_overview). tsc, eslint, vitest 7/7, next build, OpenNext build.
NOT executed: UI in a real browser or against live data; no e2e tests. Per-topic/board/year practice filters exist in the RPC but not yet in the UI; question bank browse and reveal page not built.

## M4 — Mock exams (2026-12-22)
Built: migration 007 (blueprints, chapter rules, attempts, answers, server clock, server scoring, negative marking per blueprint, default 0) and 008 (deadline closing now persists: 007 raised after finalizing, which rolled it back; overdue attempts now show in history); /app/mock (list, history), timed runner (palette, mark for later, autosave with retry, unsaved-answer warning, auto-submit), result review; /admin/exams (draft, publish, archive).
Executed: rolled-back DB tests with simulated users — 007: 19 checks (RBAC, publish blocked on too few questions, published immutable, no key leak, autosave, ownership, direct writes denied, scoring, deadline); 008: 5 checks. Security advisor re-run. tsc, eslint, vitest, next build, OpenNext build.
NOT executed: UI in a real browser or against live data; timer/autosave behaviour in a browser; no e2e tests.
Known limits: published blueprint is archived and re-created to change it; offline exam mode intentionally not supported.

## M5 — Progress and revision (2026-12-22)
Built: migration 009 (my_progress, start_revision, spaced schedule 1/3/7/14 Asia/Dhaka days computed from answer history; no new tables); /app/progress; dashboard due-revision card.
Fixed: during a live mock exam a student could have read keys of exam questions via reveal_question or practice sessions. Practice/reveal/revision/finished-review RPCs now raise exam_in_progress. Limit: a second account or device signed into another account can still look questions up.
Mastery labels are estimates (see src/lib/student/mastery.ts).
Executed: rolled-back DB test, 18 checks; tsc, eslint, vitest, next build, OpenNext build. NOT executed: browser/live verification, e2e.

## M6 — Engagement, announcements, offline (2026-12-22)
Built: migration 010; /app/rewards, /app/downloads, /offline-practice (static), daily challenge, announcements (/admin/announcements), service worker + PNG icons, offline answer sync.
Decisions: XP computed from answer history (no mutable ledger); offline answers earn no XP; leaderboard is opt-in, same track, generated alias; service worker never caches signed-in pages.
Trade-off for owner review: offline packs contain answer keys, so a pack downloaded before a mock exam can be read during it (download itself is blocked while an exam is live).
Executed: rolled-back DB test (14 checks); Playwright on a local production build: SW takes control, server stopped + offline, offline page served, pack practice, answer queued, Bangla and KaTeX render. tsc, eslint, vitest, next build, OpenNext build.
NOT executed: download and sync against the live project, behaviour on the deployed Cloudflare site, install prompt on a phone.
Performance note: weekly_leaderboard computes XP per opted-in user; fine for small cohorts, needs a materialised table before large scale.

## M7 — Admin completion and hardening (2026-12-22)
Built: migration 011; admin dashboard/students/team/AI pages; suspension enforced inside student RPCs; security headers; forgot/update password; profile page; admin link for staff; docs.
Data change: owner's account granted super_admin at their request.
Executed: rolled-back DB test (14 checks); security advisor (intentional definer warnings, leaked-password protection off; no anon-executable definer functions); tsc, eslint, vitest 10/10, Playwright 14/14 (axe on public pages, light and dark), next build, OpenNext build, wrangler dry-run, clean npm ci.
NOT executed: signed-in screens in automation; password-reset email end to end.

## Question bank, filters, images (2026-12-22)
Built: migration 012 (question-images bucket: 1 MB, PNG/JPG/WebP, upload-only for editor roles; browse_questions, bank_filters); /app/bank with search and filters; question detail with reveal; topic/difficulty/board/year practice filters; image upload and display.
Fixed: reviewers without edit rights could not see the question they were approving.
Limits: images are public by URL (random names); replaced or unused uploads are not cleaned up; image questions are left out of offline packs; bank answers are not counted in progress.
Executed: rolled-back DB test (13 checks); tsc, eslint, vitest, Playwright, next build, OpenNext build. NOT executed: a real file upload through Storage; signed-in screens in a browser.

## Feature batches 1–4 (2026-12-22)
Built: migrations 013–016 and their screens (see ROADMAP "Feature batches").
Executed: rolled-back DB tests (013: 9, 014: 17, 015: 10, 016: 13 checks); tsc, eslint, vitest, next build, Playwright on public pages and route protection; security advisor (RLS-without-policy on 5 RPC-only tables is intentional; definer warnings intentional; leaked-password protection still off; no anon-executable definer functions).
NOT executed: any signed-in screen in a browser; a real Storage upload; printing; read-aloud on a device; the deployed Cloudflare site. The live database has no questions yet.
Limits: delayed exam results cannot stop a student seeing the answer if the same question is also in practice or the bank. Re-scoring assumes option order is unchanged. Privacy and terms are drafts awaiting owner review.

