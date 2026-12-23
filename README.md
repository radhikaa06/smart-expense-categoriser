# Smart Expense Categorisation for Indian UPI and Bank Statements

Upload a CSV statement, remove duplicates, categorise transactions, correct
mistakes, track monthly budgets and view a simple dashboard.

BTech final year project. Work is in progress.

## Done so far (Phase 0: setup)

- Express backend with a `GET /health` endpoint
- PostgreSQL for local development with Docker Compose
- Prisma with the first migration (`User` table)
- Jest + Supertest tests for the health endpoint

## How to run

You need Node.js and Docker Desktop (running).

1. Copy `.env.example` to `.env` and `backend/.env.example` to `backend/.env`.
   Set your own password, the same one in both files.
2. Start the database from the project root: `docker compose up -d --wait`
3. Set up the backend:

   ```bash
   cd backend
   npm install
   npx prisma migrate dev
   npm test
   npm run dev
   ```

4. Open http://localhost:4000/health

Expected: `{"status":"ok","database":"connected"}`
