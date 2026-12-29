# Smart Expense

[![Tests](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/test.yml)

BTech final year project: *Smart Expense Categorisation for Indian UPI and Bank Statements*

Indian bank statements are hard to read. A month of UPI payments is several pages of lines like
this one:

```text
02/12/2026   UPI/DR/SAMPLE KIRANA STORE/groceries   1,240.50
```

Smart Expense takes the statement you download from your bank or UPI app, works out what each
payment was for, and shows where the month's money went. You can then set budgets, save towards a
goal and see roughly how much you can still spend each day.

It gets some payments wrong. When it has too little to go on, it marks the payment "Not sure" and
waits for your answer. The next payment to the same shop then uses that answer.

[![Dashboard on a computer and on a phone](docs/images/cover.png)](https://smart-expense-app-seven.vercel.app)

**Try it:** open the [live app](https://smart-expense-app-seven.vercel.app), create an account and
upload [`sample-statement.csv`](sample-data/sample-statement.csv). It runs on free hosting, so the
first request after a quiet period takes a few seconds. Please use the sample file and not your real
statement, because this is only a student project.

## Features

- Reads PDF (also with a password), Excel and CSV statements from banks, PhonePe and BHIM
- Skips payments it already has, so overlapping statements are fine
- 11 built-in categories, and you can add your own, such as Gym or Rent
- Search, filters, notes and tags on every payment
- A monthly budget, with a warning at 50%, 80% and 100%, in total and per category
- Savings goals, recurring payments, a calendar and charts for longer periods
- Turns a messy statement into a clean CSV without saving anything

<table>
  <tr>
    <td width="50%"><img src="docs/images/transactions.png" alt="List of payments with search and filters. Two of them are marked Not sure"></td>
    <td width="50%"><img src="docs/images/budgets.png" alt="Budget cards for each category. Groceries is over its limit"></td>
  </tr>
  <tr>
    <td>Payments, two of them waiting for an answer</td>
    <td>Budgets, with Groceries over the limit</td>
  </tr>
  <tr>
    <td><img src="docs/images/analytics.png" alt="Chart of the spending on each day over 90 days"></td>
    <td><img src="docs/images/calendar.png" alt="Calendar with the income and expenses of each day"></td>
  </tr>
  <tr>
    <td>Spending over 90 days</td>
    <td>Calendar view</td>
  </tr>
</table>

All names and amounts in the pictures are made up.

## How a payment gets its category

The app goes through this list and stops at the first step that has an answer:

1. The category you chose earlier for the same shop or person
2. The words you gave to your own categories
3. Keywords for cash and income, such as "ATM" or "salary"
4. A shop name that says what it sells, such as "petrol pump" or "medical"
5. The machine learning model, if its confidence is at least 35%
6. The other keywords
7. Payments to a person count as a transfer

If nothing fits, it saves its best guess and marks the payment "Not sure". If the model is
offline, step 5 is skipped and everything else keeps working.

```mermaid
flowchart TD
    F["Website<br/>React"] --> B["API<br/>Node.js, Express"]
    B --> D[("PostgreSQL")]
    B <-->|"text, category"| M["Model<br/>Python, FastAPI"]
```

The website uses React with Vite and Recharts. The API uses Express, Prisma and Zod. The model is a
linear SVM on TF-IDF features, trained with scikit-learn. It runs as a separate service because the
machine learning libraries are in Python and the rest of the backend is in Node.js. All three parts
are hosted on Vercel, and the database is on Neon.

## The difficult parts

**Reading a PDF.** A PDF has no table inside, only pieces of text and their positions on the page.
The app rebuilds the rows and columns from these positions. Banks align their columns in different
ways, so it tries several rules and keeps the result where every balance equals the previous balance
plus credit minus debit. If the numbers do not add up, it saves nothing and says so.

**One payment in two statements.** The same UPI payment can be in the bank's statement and in the one
from PhonePe, with a different description. The 12-digit UPI number is the same in both, so the app
uses it to find the copy. Uploading the same file twice is blocked by a unique rule in the database.

**A model that learned a surname.** One training note said "Gupta bhel". After training, the new
model wanted to put people called Gupta under Food. That version was never released. Names are now
removed from the training notes, and a test checks that a person is not taken for a shop.

How the dashboard numbers are calculated is explained in [docs/calculations.md](docs/calculations.md).

## How accurate is it?

The whole app gets **75.0%** of 108 test notes right. It fills in 81% of them without asking, and 85%
of those are correct.

| Method | Accuracy | Macro F1 |
|---|--:|--:|
| Keyword rules only | 27.8% | 26.2% |
| Naive Bayes | 69.4% | 67.0% |
| Logistic Regression | 66.7% | 67.2% |
| Linear SVM | 66.7% | 67.2% |
| **Whole app: SVM with extra training rows, plus rules** | **75.0%** | **71.7%** |

Macro F1 gives every category the same weight, so a small one counts as much as Food.

Naive Bayes has the best accuracy of the three plain models here, but this table was not used to
choose. With 108 notes, one note changes the result by almost 1%. The choice was made with
cross-validation on the 432 training notes, where the SVM had the best macro F1: 60.8%, against 60.3%
for Logistic Regression and 56.7% for Naive Bayes.

The scores have two limits:

- The labels have not all been checked by hand, so the scores can still change.
- The notes come from a public
  [Kaggle dataset](https://www.kaggle.com/datasets/prasad22/daily-transactions-dataset) of short
  handwritten notes, such as "onion 1 kg" or "milk half gold". Text from a bank looks different, and
  the accuracy on real statements has not been measured yet.

[docs/machine-learning.md](docs/machine-learning.md) has the full comparison, the typical mistakes and
the experiments that did not help.

## Run it on your computer

You need [Node.js 26](https://nodejs.org) and
[Docker Desktop](https://www.docker.com/products/docker-desktop/), and
[Python 3.14](https://www.python.org) if you want to run the model too.

```bash
git clone https://github.com/radhikaa06/smart-expense-categoriser.git
cd smart-expense-categoriser
```

Copy `.env.example` to `.env`, and `backend/.env.example` to `backend/.env`. Put the same database
password in both files and a long random text in `JWT_SECRET`.

Start the database and the API:

```bash
docker compose up -d --wait
cd backend
npm install
npm run migrate:deploy
npm run dev
```

Start the website in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The model is optional. To use it, open a third terminal (on macOS and Linux, write `.venv/bin/python`
instead of `.venv\Scripts\python`):

```powershell
cd ml-service
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app:app --port 8000
```

The app is now at http://localhost:5173.

<details>
<summary>Which columns a statement needs</summary>

<br>

A date, a description, and the amounts. These can be in two columns (debit and credit) or in one
column with a type, as in PhonePe and BHIM. Usual bank names such as `Narration`, `Transaction Date`
and `Debit (INR)` are recognised, and account details above the table are ignored.

| Date | Description | Reference No | Debit | Credit |
|---|---|---|--:|--:|
| 01/12/2026 | UPI/DR/SAMPLE FOOD DELIVERY/order payment | REF000000000001 | 349.00 | |

Dates can look like `15/01/2026`, `2026-01-15` or `15-Jan-26`. The largest file is 4 MB. The reference
number is optional, but without it two equal payments on one day count as one.

</details>

## Tests

There are 149 tests for the API and 16 for the model service. GitHub runs them on every push. The
website has no automated tests yet.

```bash
cd backend
npm test
```

```powershell
cd ml-service
.venv\Scripts\python -m pytest
```

## Privacy

Passwords are stored as bcrypt hashes, and every database query is limited to the logged-in user.
Before a payment text is used for training, UPI IDs, phone numbers and account numbers are replaced.
Real statements, training data and secrets are not in this repository.

## What is missing

- All labels checked by hand, and a test with real bank text
- More examples for small categories. Transfers is the weakest one
- Google Pay and Paytm statements are supported, but only tried with made-up files
- A limit on login attempts
- A trial with 5 to 10 people, and then training with their corrections

## More documentation

[API](docs/api.md) · [Calculations](docs/calculations.md) ·
[Machine learning](docs/machine-learning.md) · [Deployment](docs/deployment.md) ·
[Progress](PROGRESS.md)

Made by [Radhika Agarwal](https://github.com/radhikaa06).
