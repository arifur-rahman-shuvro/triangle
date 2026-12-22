# Risk register

| Risk | Level | Mitigation / status |
|---|---|---|
| No licensed, reviewed question content | High | Only enter content you have the right to use; provenance labels enforced |
| Official 2026 exam patterns not verified | High | Patterns are data; call them practice mocks until a source is recorded |
| Minors' data; no privacy notice or account deletion yet | High | Write before public launch |
| Backups not tested; no monitoring | High | Check the Supabase plan's backup terms; do a restore drill before launch |
| Solo operator with independent review off | Medium | Turn on when a second person joins; audit log records changes |
| Exam keys via offline pack or second account | Medium | Keep a separate exam-only pool if exams ever become competitive |
| Signed-in flows lack automated tests | Medium | Needs a disposable Supabase project for e2e |
| Leaked-password protection off | Medium | Supabase Auth setting; owner decision |
| Leaderboard cost grows with users | Low | Materialise XP |
| terser advisory (build tool only) | Low | Wait for OpenNext update; do not force-downgrade |
