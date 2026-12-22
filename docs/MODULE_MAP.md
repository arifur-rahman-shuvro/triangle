# Module map

| Module | Pages | Code | Migrations |
|---|---|---|---|
| Auth & profile | /login, /register, /forgot-password, /update-password, /app/profile | src/lib/auth | 001–003 |
| Curriculum | /admin/curriculum | src/lib/admin/actions.ts | 004 |
| Question bank & review | /admin/questions, /app/bank | src/lib/admin, src/lib/student/bank.ts | 005, 012 |
| Practice & reports | /app/practice, /admin/reports | src/lib/student/actions.ts | 006 |
| Mock exams | /app/mock, /admin/exams | src/lib/exam | 007–008 |
| Progress & revision | /app/progress | src/lib/student/mastery.ts | 009 |
| Rewards, announcements, offline | /app/rewards, /app/downloads, /offline-practice, /admin/announcements | src/lib/student/engagement.ts, src/lib/offline, public/sw.js | 010 |
| Administration | /admin, /admin/students, /admin/team, /admin/ai, /admin/audit | src/lib/admin/people.ts | 011 |
