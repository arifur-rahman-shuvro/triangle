# Architecture decisions

| # | Decision | Why | Cost / revisit when |
|---|---|---|---|
| 1 | One Next.js app; student `/app`, admin `/admin` | One codebase, one auth; RBAC enforced server-side and in the database | Split if admin bundle or team grows |
| 2 | Business rules in SECURITY DEFINER SQL functions | Same rules for web and future Flutter; keys never reach clients early | SQL is harder to unit test; tests are rolled-back SQL scripts |
| 3 | Answer keys in a staff-only table | RLS cannot hide columns; a separate table can be closed | — |
| 4 | Cloudflare Workers via OpenNext, `middleware.ts` | Stable path; vinext is beta; Next 16 `proxy.ts` unsupported by OpenNext | Re-check at each Next upgrade |
| 5 | XP, streak, mastery, revision computed from answer history | Nothing mutable to forge or repair | Materialise when leaderboard gets slow |
| 6 | Published syllabus immutable; blueprints snapshotted per attempt | Old results stay explainable | Fix content by cloning a new version |
| 7 | Practice, reveal and review blocked during a live exam | Otherwise exam keys are one call away | Second accounts and downloaded packs remain (see RISKS) |
| 8 | Service worker caches only the public offline page and static files | Shared family devices must not leak another student's pages | — |
| 9 | AI: registry and interface only, database keeps it off | No spend, no AI-authored live content | Needs a reviewed migration to enable |
| 10 | No dependency on live AI, SMS or push services | No cost or vendor approval needed to run | Add when budgeted |
