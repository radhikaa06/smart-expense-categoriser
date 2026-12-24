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

## Phase 2: CSV import

`POST /transactions/import` (login needed) takes one `.csv` file, up to 4 MB,
in a form field named `file`.

- Columns: `Date, Description, Reference No, Debit, Credit`
  (`Reference No` is optional). Dates like `15/01/2026` or `2026-01-15`.
- Every row is checked. Bad rows are reported with their line number and the
  good rows are still saved.
- Duplicates are skipped, both inside the file and against earlier uploads,
  so uploading the same file twice adds nothing new.

Example response:

```json
{ "totalRows": 10, "imported": 8, "duplicates": 1, "failed": 1,
  "errors": [{ "row": 5, "message": "Debit is not a valid amount" }] }
```

`sample-data/sample-statement.csv` is a made-up statement for trying this out.

Known limit: a row is identified by its date, amount, type, description and
reference number. If a statement has no reference numbers, two identical
payments on the same day are treated as one.

## Phase 3: keyword rules (in progress)

- Keyword rules give every imported or hand-added transaction one of 11
  categories: Food, Groceries, Transport, Shopping, Bills & Recharge, Health,
  Entertainment, Transfers, Cash, Income, Other.
- Tools for the labelled data, run from `backend/`:
  - `npm run data:split -- <labelled.csv> <folder>` makes a train file and a
    fixed 20% test file (same category mix, seed 42).
  - `npm run rules:evaluate -- <test.csv>` prints accuracy, macro F1, scores
    per category and the confusion matrix.
- Identifiers (UPI ids, phone, account and reference numbers) are masked
  before any statement text is used as data.

### Rule scores (provisional)

| Rules | Test accuracy | Test macro F1 |
| ----- | ------------- | ------------- |
| Before tuning | 23.1% | 18.5% |
| After adding keywords found in the train part | 30.6% | 27.0% |

Measured on 108 test notes (432 train, seed 42). Read them with these limits:

- **Provisional:** the labels are suggestions that nobody has checked yet. The
  scores must be measured again after the check.
- **Not bank narrations:** the data is short hand-written expense notes from the
  Kaggle [Daily Transactions Dataset](https://www.kaggle.com/datasets/prasad22/daily-transactions-dataset),
  which its author calls dummy data. The scores do not show how the rules do on
  a real bank statement.
- **Few rows:** Bills & Recharge, Income, Entertainment and Transfers have under
  30 notes each, and Cash has none, so it is not in the score.

`backend/scripts/suggest-labels.js` builds the list to check from the source
file. It does not use the keyword rules, so the rules are not marking their own
work.

## Phase 5: frontend

React + Vite app that works on phones and in dark mode:

- **Login:** create an account or log in.
- **Upload:** send a CSV and see new, repeated and wrong rows.
- **Transactions:** correct a category, add, edit, delete, and see only the
  rows that need review (the ones the rules could not recognise).
- **Budgets:** a monthly limit per category, with a warning from 80% and when
  it is crossed.
- **Dashboard:** money spent and received, spending by category, budgets.

| Method | Path | Login needed |
| ------ | ---- | ------------ |
| GET | `/transactions?month=2026-12` | Yes |
| PUT | `/budgets` | Yes |
| DELETE | `/budgets/:id` | Yes |
| GET | `/reports/summary?month=2026-12` | Yes |
| GET | `/reports/months` | Yes |
| GET | `/reports/categories` | No |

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

5. In a second terminal, start the frontend and open http://localhost:5173

   ```bash
   cd frontend
   npm install
   npm run dev
   ```
