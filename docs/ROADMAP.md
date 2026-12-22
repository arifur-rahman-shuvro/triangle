# ত্রিভুজ — Roadmap

Status legend: ⬜ not started · 🟨 in progress · ✅ done (only after it is built AND verified)

Environment: GitHub `arifur-rahman-shuvro/triangle` (was empty at start) · Supabase project `trivuz` (`aafbksupyahqxhxeitfn`, empty at start) · Cloudflare account connected (no resources at start). Nothing is deployed to Cloudflare until the owner approves.

## Fixed decisions (see docs/ARCHITECTURE_DECISIONS.md once written)
- One Next.js app (App Router, TypeScript, Tailwind). Student at `/`, admin at `/admin` — same backend, separate shells, server-side RBAC.
- Supabase is the single source of truth: Postgres + RLS + Auth + Storage. Business rules live in SQL functions (RPC) so a future Flutter client reuses them.
- Scoring and deadlines are decided only in Postgres (`submit_test_attempt`, idempotent).
- Hosting target: Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`). Compatibility checked before first deploy; deploy needs owner approval.
- AI: schema + provider interface + admin switches only. No live provider, no spend.
- Exam patterns, marks, durations, negative marking: always data, never code. Negative marking default OFF. Official-pattern facts are marked "unverified" until a source is recorded.

## Milestones

### M0 — Plan & audit  ✅
_Documents written; see AUDIT.md for gaps._
- ROADMAP, repository audit, ADR, product ideas (10+ with value/effort/risk), risk register.
- Exit: documents committed; blockers listed.

### M1 — Foundation  🟨
_Built. Login/register pages checked live; full signup flow not verified by Claude._
- Next.js scaffold, design tokens (Indigo/Navy/Teal/Amber), Noto Sans Bengali, light/dark/system theme, reduced motion.
- ত্রিভুজ logo (SVG mark + lockup, favicon, app icons), PWA manifest.
- DB migration 001: profiles, roles, permissions, audit_log, helper functions, RLS.
- Supabase SSR auth (email + password; phone OTP only if provider is enabled), recovery, session handling.
- Student shell (bottom nav / sidebar) and Admin shell; route guards.
- Exit: register → login → onboarding (SSC/HSC, class, group, board, year) works against `trivuz`; non-admin blocked from `/admin` by direct calls (tested).

### M2 — Curriculum & content infrastructure  🟨
_Core built (JSON import instead of CSV). Remaining: image upload, source files, version compare, question remapping, learning outcomes and groups UI._
- Migration 002: tracks, boards, groups, subjects, papers, syllabus_versions, chapters, topics, learning_outcomes, source documents.
- Migration 003: questions, versions, options, explanations, sources, tags, mappings, reports, review tasks.
- Admin: curriculum manager (versioned, publish/supersede), question editor (options, key, explanations, provenance, KaTeX formulas, images via Storage), CSV import with validation and preview.
- Review workflow DRAFT → EDITOR_CHECK → ACADEMIC_REVIEW → APPROVED → PUBLISHED enforced in the database (no self-approval of key changes; AI items stay draft).
- Exit: an admin creates a question, a different reviewer approves, it publishes, a student sees it with the correct provenance label.

### M3 — Practice & question bank  🟨
_Practice built and DB-tested. Remaining: question bank browse/search, topic/board/year filters in UI, browser verification._
- Student question bank browse/filter/search (Bangla + English), provenance badges, out-of-syllabus warnings.
- Practice engine (quick, chapter, topic, board, custom), instant/end feedback, bookmarks, reports, session history, wrong-answer tracking.
- Exit: full practice flow on real DB rows; answers survive refresh.

### M4 — Mock exam engine  🟨
_Core built and DB-tested. Remaining: scheduling, admin preview, result adjustments/re-evaluation, browser verification._
- Migration: exam_blueprints (versioned), mock_tests, attempts with blueprint snapshot, responses, results, result_adjustments.
- Server timer, autosave, palette, mark-for-review, auto-submit at deadline, idempotent submit, server scoring, review rules, re-evaluation records.
- Admin exam manager: blueprints, scheduling, pool-sufficiency warnings, preview.
- Exit: scoring unit tests (correct/wrong/blank/negative on/off), double-submit test, deadline test — actually executed.

### M5 — Results, analytics, revision  🟨
_Built and DB-tested: chapter/topic progress with sample guards, spaced revision. Remaining: trends over time, admin question-quality analytics, browser verification._
- Result page, subject/chapter/topic breakdown with denominators, sample-size guards, measured vs estimated labels.
- Revision: wrong queue, bookmark collections, spaced repetition (1/3/7/14 days), mastery across separate sessions.
- Exit: analytics reconcile with raw responses in tests.

### M6 — Engagement & PWA/offline  🟨
_Built: derived XP, badges, daily challenge, opt-in pseudonymous leaderboard, announcements, offline packs with sync, service worker. Remaining: web push (not built), online browser verification of download and sync._
- XP ledger with caps, streak (Asia/Dhaka), badges, daily challenge, privacy-safe leaderboard (opt-in, pseudonymous). 1v1 battles deferred until child-safety review (see risks).
- Service worker, offline syllabus + downloaded packs (IndexedDB), local response queue, sync status, conflict policy. Offline practice is never presented as an official timed exam.
- Notifications + announcements (in-app).

### M7 — Admin completion & hardening  🟨
_Built: dashboard, students, roles, review toggle, AI registry (off), suspension enforced, security headers, public-page e2e + accessibility, password reset, profile. Remaining: items in AUDIT.md._
- Dashboard (real counts only), student management (privacy-aware), reports/moderation inbox, roles & permissions UI, audit log viewer, AI control centre (switches, budgets, prompt versions — inactive).
- Security pass: RLS tests, IDOR checks, rate limiting, upload validation, Supabase advisors clean.
- Accessibility + performance pass; Playwright e2e for critical flows; README/admin guide/content guide.
- Exit: release checklist from the blueprint (section 14.3) reviewed item by item, with gaps stated honestly.

### M8 — Deployment (needs owner approval)  ⬜
- OpenNext build, wrangler config, staging then production, secrets via Cloudflare/Supabase (never in repo).

## Feature batches (2026-12-22, owner authorised all)
Built, database rules tested with rolled-back SQL; signed-in screens **not** yet checked in a browser:
- Account deletion request (7-day wait), privacy/terms drafts, app error log, content export (migration 013).
- Custom tests, exam schedule, delayed results, re-scoring (014).
- Version compare, question remap, groups, learning outcomes, private source files, question quality analytics (015).
- Settings, reminders, study plan, confidence and mistake tags, friend challenge, printable sheet, read-aloud, weekly league, rest day (016).

Still open: web push, Google/phone login, paid AI, Android app, option images, onboarding using the admin-defined groups.

## Out of scope for now
Android/Flutter, live AI, BCS/admission/job content, CQ/essay grading, parent portal, open chat.

## Risks (short)
| Risk | Mitigation |
|---|---|
| Official 2026 SSC/HSC patterns not verified | Pattern data + source URL fields; unverified patterns labelled "Practice Mock" |
| No licensed question content yet | Only clearly fictional dev seed; production content entered by admins; no scraping |
| OpenNext/Workers compatibility with newest Next | Pin versions, test `opennextjs-cloudflare build` before M8 |
| Minors + social features | Leaderboards opt-in/pseudonymous; no messaging; battles after safety review |
| Scope vs. a single chat session | Milestones are independently shippable; dev log + handoff per milestone |
