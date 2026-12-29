# Progress

Current phase: 6 (Deployment). Phases 3 and 4 have provisional scores and are
waiting for the label check.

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

## Phase 4 (Machine learning): code done, scores PROVISIONAL
- Branch: phase-4-ml (made on top of phase-3-labelled-data). 60 Jest tests and
  10 pytest tests passing at that time.
- Done: three models compared with the rules, calibrated Linear SVM saved,
  confidence limit, FastAPI service, Node client with the rules as fallback,
  review list in the app, retrain script.
- Database: added confidence, categorySource and needsReview to Transaction.
- Checked by hand: ML service stopped (rules answer), review and "Keep this" on
  desktop and phone size.
- After the label check: split again, train again, update every score.
- Not done: comparison after retraining, because there are no real user
  corrections yet. Do it after the trials in Phase 7.
- Viva questions not yet answered.

## Phase 5 (Frontend): code done, 44 backend tests passing
- Branch: phase-5-frontend (made on top of phase-3-rules).
- Budget table, budgets and reports API, and the React app: login, upload,
  transactions, budgets, dashboard.
- Checked by hand in a browser on desktop and phone size: new account, upload,
  repeated upload, wrong rows, category correction, add, edit, delete, budgets,
  server stopped and restarted, expired session, wrong password.
- No automated frontend tests. Not yet tried by a real new user.

## Phase 6 (Deployment): live, Phase 6 not finished
- Branch: phase-6-deployment. 63 Jest tests and 11 pytest tests passing.
- Done: shared key for the ML service, Vercel settings, separate pooled and
  direct database addresses, GitHub Actions workflow, docs/deployment.md.
- The workflow steps passed on a clean copy with an empty database on Windows.
  The workflow has also passed on GitHub.
- Live since 2026-12-24: https://smart-expense-app-seven.vercel.app
- Checked live: website opens, backend and database connected, ML service
  answers with the right key and refuses a wrong one (401).
- Failure test, live: a backend version with a wrong database address was
  promoted. `/health` gave 503 "disconnected" and the website still opened.
  After promoting the good version, `/health` gave 200 again.
- The student tried the live website and reported that it works. The database
  then held 10 transactions from the sample file: 5 categories from the model,
  5 from the rules. No budget and no corrected category was saved yet.
- Merged into main.
- All three Vercel projects are connected to GitHub (branch main).
- Monitoring: a daily GitHub Actions check (merged into main). Tested
  with working and broken addresses; the first run on GitHub passed.
- Still to do: a budget and a correction on the live website.

## Finance upgrade: live since 2026-12-24
- Branch: fintech-upgrade (made on top of ui-refresh). 84 Jest tests passing.
- The student asked for more than the first scope: new design, dashboard with
  charts and insights, transaction filters with merchant, notes and tags,
  budget alerts, savings goals, daily safe-to-spend, recurring payments,
  analytics and a calendar.
- Database: migration add_finance_features. It only adds tables and columns, so
  no data is lost. It ran on Neon before the new backend went online.
- Checked in a browser with a script: the full flow, phone, tablet and computer
  sizes, light and dark mode. No automated frontend tests in the repository.
- Limits: "Total balance" is income minus expenses in the app, not the real bank
  balance. Reminders are shown inside the app only.

## Original bank statements: live since 2026-12-25
- Branch: bank-statement-format. 99 Jest tests passing.
- Upload accepts the original PDF, .xlsx or CSV. It finds the table under the
  account details, knows common bank column names and asks for a PDF password.
- PDF amounts are checked against the balance column. If they do not match,
  nothing is saved. "Only convert to CSV" gives the converted file back.
- Tested with one real CSV statement (totals match the bank's totals) and with
  made-up PDFs. Not yet tested with an original PDF from a bank.
- Limits: no scanned PDFs, no old .xls files, no statements with one amount
  column. Most payments to people are marked for review by the model.

## PhonePe and BHIM statements: live since 2026-12-25
- Branch: upi-app-statements. 111 Jest tests passing.
- One amount column with a debit/credit type is supported. Failed BHIM payments
  are left out. The UPI number stops one payment from being counted twice.
- Checked with one real PhonePe PDF (35 payments) and one real BHIM PDF (171)
  against a separate Python reader: all dates, amounts, directions and UPI
  numbers are the same.
- Only the name and note go to the rules and the model. "Paid to" made the model
  answer Transport. Accuracy on the test set did not change (75.0%).
- Limits: names of people and unknown shops go to the review list. Google Pay
  and Paytm files are not tested.

## Names, Google Pay and Paytm: live since 2026-12-25
- Branch: remember-payees. 128 Jest tests passing. No database change.
- Payments to people become Transfers. The app decides this from a list of
  surnames, business words and the UPI id, so it can be wrong for a shop that
  is registered under a person's name.
- A correction is copied to the other payments with the same name and used in
  later uploads. Rows the user chose are not changed. Two different choices for
  one name switch this off for that name.
- Rows to review in the three real files: from 334 to 149 of 376.
- Google Pay and Paytm: made-up files only, no real statement tested yet.

## Name, UPI ID and note columns: built 2026-12-25
- Branch: gpay-csv. 139 Jest tests passing.
- A CSV can have the name, UPI ID and note in their own columns.
- A shop type in the name (petrol pump, medical, kirana) decides before the model.
- Tried with three sample Google Pay files (36, 30 and 21 rows). All rows and
  totals are right. They are not real exports, so a real Google Pay statement
  is still not tested.
- Known mistakes: Amazon Pay India becomes Entertainment, and Blinkit with the
  note "Grocery delivery" becomes Food.

## Analytics pie chart and phone heading: live since 2026-12-25
- Branch: analytics-pie. Frontend only.
- Card titles next to buttons no longer shrink to one letter per line on phones.
- The pie chart shows the share of each category. A category keeps its colour in
  every period. Cash and Other share one grey slice.

## Synthetic training rows and lavender theme: live since 2026-12-25
- Branch: lavender-and-training. 139 Jest tests and 15 pytest tests passing.
- The model learned from 184 cleaned rows out of three synthetic files. Whole
  app on the test notes: 75.0% to 76.9%. Details in docs/machine-learning.md.
- Scores are still provisional, because the 540 labels are not checked.
- The theme is light lavender. Income stays green in charts and amounts, so it
  is easy to tell from expenses.

## Own categories: built 2026-12-25
- Branch: own-categories. 148 Jest tests passing.
- New table `Category`. No existing table or row changes. The migration ran
  on the live database before the code was merged.
- Each user can add, rename and delete categories, on the Categories page or
  from any category list. Deleting one moves its payments.
- Order: choice for a name, words of own categories, model, keyword rules.
- Limits: the model never predicts an own category. The built-in ones cannot be
  renamed or hidden.

## More training notes: built 2026-12-30, not live yet
- Branch: more-training-notes. 149 Jest tests and 16 pytest tests passing.
- 317 unused notes of the same Kaggle file are extra training rows now.
- The label answers of 2026-12-24 reached train and test only now (12 labels).
- Whole app, cross-validation on 432 notes: 63.7% to 68.5%. On the 108 test
  notes: 75.0% before and after. Details in docs/machine-learning.md.
- Still open: check the labels, more examples for the small categories, and a
  test set of real bank text with the names hidden.

Notes:
- Prisma is pinned to 6.19.3 (simpler setup for a CommonJS project).
  `npm audit --omit=dev` reported 4 high issues in Prisma's config tooling.
  Re-check before deployment (Phase 6).
- `prisma migrate dev` refuses to run without a terminal when it has a warning
  to confirm. The fingerprint migration was made with `prisma migrate diff`
  and applied with `prisma migrate deploy`.
