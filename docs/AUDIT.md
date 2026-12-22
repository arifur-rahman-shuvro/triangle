# Repository and blueprint audit (2026-12-22)

Start state: the GitHub repository was empty; there was no code to preserve.
The blueprint PDF was first read on 2026-12-22, after M1–M6 were built from the two text prompts. Gaps found against it:

## Built
Auth, onboarding, RBAC, versioned syllabus, MCQ CMS with review workflow and JSON import, chapter/quick practice, explanations, bookmark, report queue, timed mock with autosave and idempotent server scoring, revision, progress, XP/badges/daily challenge/opt-in leaderboard, offline packs and sync, audit log.

## Not built (blueprint items)
- Question bank browse/search; topic, board, year and difficulty filters in the UI (the practice function supports most of them)
- Board-question detail page; image/diagram upload; source document attachments
- Subject → chapter → topic drill-down (practice starts from a chapter list)
- Custom test builder; scheduled exams; delayed result release; answer-key change re-evaluation
- Theme/text-size/notification settings; active sessions; account deletion request
- Privacy notice, terms, support contact (release gate; needs owner's wording)
- Backup/restore procedure tested; error monitoring and alerts (release gates)
- Streak freeze, leagues, 1v1 battles (battles wait for a child-safety review)
- Google/phone OTP login; web push; AI assistant; Android app

## Verified how
Database behaviour: rolled-back SQL tests per migration with simulated users. Browser: public pages, route protection, offline flow (automated). Signed-in screens: owner's manual check on the live site; no automated coverage.
