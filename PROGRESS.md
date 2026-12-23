# Progress

Current phase: 0 (Setup)

- Done: folders, Express health endpoint, PostgreSQL via Docker Compose, first
  Prisma migration, 2 health tests passing, health checked with database stopped
  and restarted.
- Pending: viva questions, GitHub repository creation and push (needs the
  student's OK), merge into main after confirmation.

Notes:
- Prisma is pinned to 6.19.3 (simpler setup for a CommonJS project).
  `npm audit --omit=dev` reports 4 high issues in Prisma's config tooling.
  Re-check before deployment (Phase 6).
