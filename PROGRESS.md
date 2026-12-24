# Progress

Current phase: 2 (CSV import)

## Phase 0 (Setup): done and merged into main
- Folders, Express health endpoint, PostgreSQL via Docker Compose, first Prisma
  migration, health checked with database stopped and restarted.
- Viva questions not yet answered.

## Phase 1 (Login and transactions): done and merged into main
- Register, login, transaction add/list/view/edit/delete, isolation tests.
- Viva questions not yet answered.

## Phase 2 (CSV import): code done, 26 tests passing
- Branch: phase-2-csv-import.
- Same sample file uploaded twice to the running server: 10 imported, then 0.
- Pending: push and merge after confirmation, viva questions.

Notes:
- Prisma is pinned to 6.19.3 (simpler setup for a CommonJS project).
  `npm audit --omit=dev` reported 4 high issues in Prisma's config tooling.
  Re-check before deployment (Phase 6).
- `prisma migrate dev` refuses to run without a terminal when it has a warning
  to confirm. The fingerprint migration was made with `prisma migrate diff`
  and applied with `prisma migrate deploy`.
