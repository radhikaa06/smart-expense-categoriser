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

## Phase 4: machine learning (scores provisional)

A Python service (`ml-service/`) gives a category and a confidence. Same 108
test notes for everyone, and the same limits as in Phase 3: unchecked labels,
hand-written notes instead of bank narrations, few rows in some categories.

| Method | Test accuracy | Test macro F1 |
| ------ | ------------- | ------------- |
| Keyword rules | 30.6% | 27.0% |
| Naive Bayes | 64.8% | 59.5% |
| Logistic Regression | 68.5% | 68.7% |
| Linear SVM | 67.6% | 67.9% |
| Linear SVM, calibrated (saved model) | 71.3% | 70.5% |
| Whole app: saved model + rules | 75.0% | 73.7% |

- **Why Linear SVM:** it had the best macro F1 in cross-validation on the train
  part (63.9%, Logistic Regression 63.4%). The two are very close. The choice
  was made on train, not on the test scores above.
- **Calibration:** an SVM gives a distance, not a chance. Calibration turns it
  into a confidence.
- **Confidence limit 0.35:** the lowest limit where at least 80% of the accepted
  answers were right on train. On test the app filled in 73% of the rows by
  itself and 87% of those were right. The rest go to "Needs review".
- **Common mistakes:** words never seen in training (medicine names go to
  Shopping, but with low confidence), and dishes sold by weight (sweets "half
  kg" go to Groceries).

How the app decides: a Cash or Income keyword wins first (the model has never
seen Cash and does not know if money came in or went out), then the model if it
is sure, then any other keyword, and otherwise the user is asked. If the ML
service is down, only the rules are used.

Commands from `backend/` (the ML service must be running for the first one):
`npm run app:evaluate -- ../data/test.csv` and `npm run corrections:export`.
See `ml-service/README.md` for training and retraining.

## Phase 6: deployment

Live website: https://smart-expense-app-seven.vercel.app

Steps, limits and checks: [docs/deployment.md](docs/deployment.md). GitHub
Actions runs the backend, ML and frontend checks on every push.

## Phase 5: frontend

React + Vite app that works on phones and in dark mode:

- **Login:** create an account or log in.
- **Upload:** send a CSV and see new, repeated and wrong rows.
- **Transactions:** correct a category, add, edit, delete, and see only the
  rows that need review (neither the model nor the rules were sure).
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
   `JWT_SECRET` in `backend/.env`. `DATABASE_URL` and `DIRECT_URL` are the same
   on a laptop.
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

5. Optional, for better categories: start the ML service in another terminal
   (steps in `ml-service/README.md`). Without it the keyword rules are used.
6. In one more terminal, start the frontend and open http://localhost:5173

   ```bash
   cd frontend
   npm install
   npm run dev
   ```
