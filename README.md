# Smart Expense Categorisation for Indian UPI and Bank Statements

Upload a CSV statement, remove duplicates, categorise transactions, correct
mistakes, track monthly budgets and view a simple dashboard.


## Done so far (Phase 0: setup)

- Express backend with a `GET /health` endpoint
- PostgreSQL for local development with Docker Compose
- Prisma with the first migration (`User` table)
- Jest + Supertest tests for the health endpoint

## Phase 1: login and transactions

- Register and login (bcrypt password hash, JWT valid for 1 day)
- Add, list, view, edit and delete transactions, with Zod input checks
- Money stored as integer paise
- A test proves one user cannot see, edit or delete another user's data

| Method | Path | Login needed |
| ------ | ---- | ------------ |
| POST | `/auth/register` | No |
| POST | `/auth/login` | No |
| GET, POST | `/transactions` | Yes |
| GET, PUT, DELETE | `/transactions/:id` | Yes |

Send the token as `Authorization: Bearer <token>`.

## How to run

You need Node.js and Docker Desktop (running).

1. Copy `.env.example` to `.env` and `backend/.env.example` to `backend/.env`.
   Set your own password, the same one in both files, and a long random
   `JWT_SECRET` in `backend/.env`.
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
