# Progress

Current phase: 1 (Login and transactions)

## Phase 0 (Setup): done and merged into main
- Folders, Express health endpoint, PostgreSQL via Docker Compose, first Prisma
  migration, 2 health tests, health checked with database stopped and restarted.
- Viva questions not yet answered.

## Phase 1: in progress
- Branch: phase-1-auth.
- The student writes findOwnTransaction in
  backend/src/services/transactionAccess.js.

Notes:
- Prisma is pinned to 6.19.3 (simpler setup for a CommonJS project).
  `npm audit --omit=dev` reported 4 high issues in Prisma's config tooling.
  Re-check before deployment (Phase 6).
