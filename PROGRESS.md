# Progress

Current phase: 5 (Frontend). Phase 3 has provisional scores and is waiting for
the label check; Phase 4 needs the checked labels.

## Phase 0 (Setup): done and merged into main
- Folders, Express health endpoint, PostgreSQL via Docker Compose, first Prisma
  migration, health checked with database stopped and restarted.
- Viva questions not yet answered.

## Phase 1 (Login and transactions): done and merged into main
- Register, login, transaction add/list/view/edit/delete, isolation tests.
- Viva questions not yet answered.

## Phase 2 (CSV import): done and merged into main
- Same sample file uploaded twice to the running server: 10 imported, then 0.
- Viva questions not yet answered.

## Phase 3 (Keyword rules and data): in progress
- Branch: phase-3-rules. 37 tests passing.
- Done: keyword rules (used on import and on manual add), masking function,
  stratified split script, scoring script (accuracy, macro F1, confusion matrix).
- Data: 540 notes from the Kaggle "Daily Transactions Dataset", in
  `data/to-check.csv`. Hand-written notes, not bank narrations. No public
  dataset with real Indian narrations was found.
- Rules on the 108 test notes: 23.1% accuracy and 18.5% macro F1 before tuning,
  30.6% and 27.0% after. New keywords came from the train part only.
- PROVISIONAL: the student has not checked the labels yet. After the check, run
  the split and the scoring again and update the README.
- Still open: a real statement as a separate test. Person names must be masked
  first (the masking function does not do names yet).
- Labelled data stays in `data/` (ignored by Git).

## Phase 4 (Machine learning): not started, needs the checked labels

## Phase 5 (Frontend): code done, 44 backend tests passing
- Branch: phase-5-frontend (made on top of phase-3-rules).
- Budget table, budgets and reports API, and the React app: login, upload,
  transactions, budgets, dashboard.
- Checked by hand in a browser on desktop and phone size: new account, upload,
  repeated upload, wrong rows, category correction, add, edit, delete, budgets,
  server stopped and restarted, expired session, wrong password.
- No automated frontend tests. Not yet tried by a real new user.
- After Phase 4: show low confidence results under "Needs review".

Notes:
- Prisma is pinned to 6.19.3 (simpler setup for a CommonJS project).
  `npm audit --omit=dev` reported 4 high issues in Prisma's config tooling.
  Re-check before deployment (Phase 6).
- `prisma migrate dev` refuses to run without a terminal when it has a warning
  to confirm. The fingerprint migration was made with `prisma migrate diff`
  and applied with `prisma migrate deploy`.
