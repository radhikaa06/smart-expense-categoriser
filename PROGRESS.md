# Progress

Current phase: 5 (Frontend). Phase 3 is waiting for data, Phase 4 needs the
same data.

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
- Blocked: no labelled data yet. The student will download their own bank
  statement into `..\statements-private` (outside the repository). No public
  dataset with real Indian narrations was found; synthetic ones were rejected.
- Still to do once the statement arrives: read its format, mask it (person
  names too), label about 500 rows with the student checking each label,
  split, tune rules on the train part only, then write accuracy and macro F1
  from the test part into the README.
- Labelled data stays in `data/` (ignored by Git).

## Phase 4 (Machine learning): not started, needs the Phase 3 data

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
