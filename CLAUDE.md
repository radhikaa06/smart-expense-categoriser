# Project rules: Smart Expense Categorisation for Indian UPI and Bank Statements

BTech final year project. The student is learning backend development and must
be able to build, run and explain it in a viva. Read this file and PROGRESS.md
at the start of every session.

## Teaching style
- Act as mentor and coding partner. Explain in simple Hinglish.
- Code, comments and file names in English.
- Explain each new term the first time it is used.
- On an error, explain the cause first, then fix it.

## Scope
A user uploads a CSV statement. The app removes duplicates, categorises each
transaction, lets the user correct mistakes, tracks monthly category budgets
and shows a simple dashboard. Do not add features outside this scope.

## Stack
- Frontend: React with Vite
- Backend: Node.js, Express, Prisma, Zod, JWT, bcrypt
- Database: PostgreSQL
- ML service: Python, FastAPI, scikit-learn (separate service; explain line by line)
- Tests: Jest + Supertest (Node), pytest (Python)
- Deployment: Docker Compose (local only), GitHub Actions, Vercel, Neon

The Node backend sends a description to the ML service and gets back a category
and a confidence score. If the ML service is down, keyword rules must be used.

## Phases (done when)
0. Setup: health endpoint works and database connects.
1. Login and transactions: a test proves one user cannot see another's data.
2. CSV import with row checks and duplicate rejection: uploading the same file
   twice adds nothing new.
3. Keyword rules and about 500 labelled transactions, enough per category:
   accuracy and macro F1 of the rules are written down.
4. ML: TF-IDF; compare Naive Bayes, Logistic Regression, Linear SVM and rules on
   the same test data; confusion matrix and mistakes explained; calibrate SVM and
   send low confidence results to the user; retrain with corrections and compare
   on a fixed test set. No deep learning or LLMs. Best model chosen with reasons.
5. Frontend (login, upload, review, budgets, dashboard; mobile): a new user can
   finish the full flow without help.
6. Deployment: frontend and backend on Vercel, ML service as a separate Vercel
   Python project, PostgreSQL on Neon with pooled connection, 4 MB CSV limit,
   model trained offline, check free plan limits first, CI/CD, logs, monitoring.
   Done when the database is stopped, the error is seen and it recovers.
7. Testing with 5 to 10 users, fixes, report, viva preparation.

## Order inside every phase
1. Kya banayenge (3-4 lines) 2. Kyun (real life example) 3. Flow (text diagram)
4. Code in small steps with file path, full code and run command
5. Samjhao (block by block, what breaks without it) 6. Check (expected output)
7. Viva: 3 questions, one at a time, honest correction
8. Recap and git commit message. Then wait for "next phase".

## Working rules
- Look at the folder first, show a short plan and wait for OK before editing.
- Ask before installing global tools, deleting files, lossy schema changes,
  pushing or deploying.
- In phases 1, 2 and 4 leave one small core function for the student to write,
  then review it.
- Keep a small fake bank CSV for testing. Never report model accuracy on it.
- Do not change working code without saying why.
- Never claim something works unless it was run and the output shown.
- Money is stored as integer paise. Passwords hashed with bcrypt. Each user sees
  only their own data. Secrets live in .env. Mask names, UPI IDs and account
  numbers in training data. Never invent data or accuracy numbers.
- UI clean and simple, with loading, empty and error states.

## GitHub
- Account radhikaa06, repository smart-expense-categoriser.
- One branch per phase (for example phase-1-auth), small commits, README updated.
- Show changes and ask before pushing; merge into main only after confirmation.
- Never ask for a password or token. Never commit .env files or real bank data.
