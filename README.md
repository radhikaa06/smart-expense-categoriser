<a href="https://smart-expense-app-seven.vercel.app"><img src="docs/images/cover.png" alt="Smart Expense: the dashboard on a computer and on a phone"></a>

# Smart Expense

[![Tests](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/test.yml)
[![Live check](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/monitor.yml/badge.svg?branch=main)](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/monitor.yml)

A web app that reads an Indian bank statement (PDF, Excel or CSV), sorts every payment into a
category, and turns the result into budgets, savings goals and monthly reports.

A line such as `UPI/DR/SAMPLE KIRANA STORE/groceries` becomes **Groceries**. When the app
is not sure about a line, it asks instead of guessing silently.

**[Live app](https://smart-expense-app-seven.vercel.app)** &nbsp;|&nbsp;
[Run it locally](#running-it-locally) &nbsp;|&nbsp;
[API](docs/api.md) &nbsp;|&nbsp;
[Machine learning notes](docs/machine-learning.md)

## What it does

**Import.** Upload the original statement from a bank, PhonePe or BHIM as PDF, Excel or CSV. Amounts read
from a PDF are checked against its balance column before anything is saved. Rows that cannot be read are listed with their line
number, and uploading the same file twice adds nothing.

**Categorise.** A text classifier and a set of keyword rules choose one of 11 categories.
Uncertain rows go to a review list, where one click confirms or corrects them. The choice is
remembered for that shop or person, also in later uploads. Payments to people are saved as
transfers. Each user can also make their own categories, such as Gym or Rent, and give them
words to look for.

**Plan.** Set a limit for the month and for single categories, with messages at 50%, 80%
and 100%. Add savings goals and recurring payments, and the app estimates how much is safe
to spend each day until the month ends.

**Understand.** The dashboard, analytics page and calendar show where the money went and
how it compares with earlier months.

<table>
  <tr>
    <td width="50%"><img src="docs/images/transactions.png" alt="Transaction list with search, filters and two rows marked Not sure"></td>
    <td width="50%"><img src="docs/images/budgets.png" alt="Budget cards; Groceries is over its limit"></td>
  </tr>
  <tr>
    <td>Transactions, with two rows waiting for review</td>
    <td>Budgets, with Groceries over its limit</td>
  </tr>
  <tr>
    <td><img src="docs/images/analytics.png" alt="Analytics page with daily spending over 90 days"></td>
    <td><img src="docs/images/calendar.png" alt="Calendar with income and expenses on each day"></td>
  </tr>
  <tr>
    <td>Analytics for the last 90 days</td>
    <td>Calendar, with the payments of one day</td>
  </tr>
</table>

The screenshots use made-up data.

## Architecture

```mermaid
flowchart LR
    F["React app"] -->|REST| B["Express API"]
    B --> D[("PostgreSQL")]
    B -->|descriptions| M["FastAPI service<br/>Linear SVM"]
    M -->|category, confidence| B
    B -.->|if unsure or offline| K["Keyword rules"]
```

| Part | Technology |
|---|---|
| Frontend | React, Vite, Recharts |
| Backend | Node.js, Express, Prisma, Zod |
| Machine learning | Python, FastAPI, scikit-learn |
| Database | PostgreSQL (Neon online, Docker locally) |
| Testing and hosting | Jest, Supertest, pytest, GitHub Actions, Vercel |

### Design decisions

- **Rules and a model together.** The model handles wording it has not seen before. The
  rules handle cash withdrawals and income, which the model cannot judge from the text
  alone, and take over completely if the ML service stops.
- **Confidence before automation.** The model's scores are calibrated, so a low score can
  be sent to the user for review.
- **Money is stored as whole paise.** ₹349.50 is saved as `34950`, which avoids the
  rounding errors of decimal numbers.
- **Duplicates are blocked by the database.** Each imported row has a fingerprint with a
  unique constraint, so two uploads at the same moment are also safe.
- **Recurring payments never add themselves.** The user confirms each one, because the same
  payment may also arrive with the next statement.

The formulas behind the dashboard are in [docs/calculations.md](docs/calculations.md).

## Model results

All methods were scored on the same 108 descriptions, none of which were used in training.

| Method | Accuracy | Macro F1 |
|---|--:|--:|
| Keyword rules | 27.8% | 26.2% |
| Naive Bayes | 69.4% | 67.0% |
| Linear SVM | 66.7% | 67.2% |
| Logistic Regression | 66.7% | 67.2% |
| Linear SVM, calibrated, with 184 synthetic rows | 72.2% | 69.5% |
| Linear SVM, calibrated, with 184 synthetic rows and 317 more notes | 72.2% | 68.6% |
| **The same model with rules (used in the app)** | **75.0%** | **71.7%** |

The model is not chosen with this table, because 108 notes are few: one note is almost 1%.
Cross-validation on the 432 training notes decides. There, the 317 extra notes raised the
accuracy of the whole app from 63.7% to 68.5%.

These scores are provisional: the labels have not been fully checked by hand yet. The text
comes from a public [Kaggle dataset](https://www.kaggle.com/datasets/prasad22/daily-transactions-dataset)
of short handwritten notes, so accuracy on real bank statements may differ. The synthetic rows
are computer-made examples. They are used for training only, never for a score. The full
comparison and the common mistakes are in [docs/machine-learning.md](docs/machine-learning.md).

## Running it locally

You need [Node.js 26](https://nodejs.org) and
[Docker Desktop](https://www.docker.com/products/docker-desktop/).
[Python 3.14](https://www.python.org) is only needed for the ML service.

```bash
git clone https://github.com/radhikaa06/smart-expense-categoriser.git
cd smart-expense-categoriser
```

Copy `.env.example` to `.env` and `backend/.env.example` to `backend/.env`. Choose a
database password and write it in both files, then set `JWT_SECRET` in `backend/.env` to a
long random text.

**Database and backend**

```bash
docker compose up -d --wait
cd backend
npm install
npm run migrate:deploy
npm run dev
```

**Frontend**, in a second terminal

```bash
cd frontend
npm install
npm run dev
```

**ML service**, in a third terminal. This one is optional; without it the app uses the
keyword rules.

```powershell
cd ml-service
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app:app --port 8000
```

On macOS and Linux, use `.venv/bin/python` instead of `.venv\Scripts\python`.

Open http://localhost:5173, create an account and upload
[`sample-data/sample-statement.csv`](sample-data/sample-statement.csv).

<details>
<summary>Statement format</summary>

<br>

The app accepts `.pdf`, `.xlsx` and `.csv` files and finds the table in them. It needs these
columns; `Reference No` is optional, and account details above the table are ignored. Statements
with one amount column and a debit/credit type, as in PhonePe and BHIM, also work. The name, UPI ID
and note can be in their own columns. The Google Pay and Paytm layouts are built and tested with
made-up files only. Common bank names such as `Transaction Date`, `Narration` and `Debit (INR)` also work.

| Date | Description | Reference No | Debit | Credit |
|---|---|---|--:|--:|
| 01/12/2026 | UPI/DR/SAMPLE FOOD DELIVERY/order payment | REF000000000001 | 349.00 | |

Dates can be written as `15/01/2026`, `2026-01-15` or `15-Jan-26`, and the file can be up to 4 MB.
Without reference numbers, two identical payments on the same day are treated as one.

</details>

## Tests

```bash
cd backend && npm test
```

```powershell
cd ml-service; .venv\Scripts\python -m pytest
```

148 backend tests and 15 ML service tests run on every push. They cover imports,
calculations, access control between users and the fallback to keyword rules. The frontend
has no automated tests yet.

## Security and privacy

Passwords are hashed with bcrypt, and every query is limited to the logged-in user. The ML
service only accepts requests with a secret key. UPI IDs, phone numbers, account numbers and
reference numbers are masked before any text is used for training. Real statements and
secrets are kept out of the repository.

This is a student project, so please try the live app with the sample statement and not
with your own.

## Repository

```text
frontend/      React app
backend/       API, database schema, keyword rules and tests
ml-service/    Prediction service, training code and saved model
sample-data/   Made-up statement
docs/          API, calculations, machine learning and deployment
```

Remaining work: finish checking the labels and score the models again, test the app with 5
to 10 people, and retrain with real corrections. Details are in [PROGRESS.md](PROGRESS.md),
and the hosting setup is in [docs/deployment.md](docs/deployment.md).

## Author

[Radhika Agarwal](https://github.com/radhikaa06), BTech final year project
