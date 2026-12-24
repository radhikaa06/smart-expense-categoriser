<div align="center">

# 💸 Smart Expense

**Smart expense categorisation for Indian UPI and bank statements**

Upload a bank statement. See where your money goes. Plan what comes next.

[![Tests](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/test.yml)
[![Live check](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/monitor.yml/badge.svg?branch=main)](https://github.com/radhikaa06/smart-expense-categoriser/actions/workflows/monitor.yml)

![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-26-3C873A?logo=nodedotjs&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)

### [🚀 Open the live app](https://smart-expense-app-seven.vercel.app)

[Features](#-features) · [Screenshots](#-screenshots) · [How it works](#-how-it-works) · [Results](#-results) · [Run it](#-run-it-on-your-computer) · [Docs](#-more-documentation)

<img src="docs/images/dashboard.png" alt="Dashboard with balance, income, expenses, savings, monthly budget, safe-to-spend estimate and a chart of the last six months" width="800">

</div>

## 🤔 The problem

Bank and UPI statements are full of lines like `UPI/DR/SAMPLE KIRANA STORE/groceries`.
Sorting them by hand to answer "how much did I spend on food?" is slow and boring.

**Smart Expense does the sorting.** It reads the statement, gives each transaction a
category, and asks you only when it is not sure.

## ✨ Features

| | Feature | What it does |
|:-:|---|---|
| 📄 | **CSV upload** | Checks every row and tells you which lines could not be read |
| 🔁 | **No duplicates** | Uploading the same file twice adds nothing new |
| 🧠 | **Automatic categories** | A machine learning model and keyword rules work together |
| 🙋 | **Needs review** | Transactions the app is not sure about are marked for you |
| 📊 | **Dashboard** | Balance, income, expenses, savings, trends and short insights from your own data |
| 🧾 | **Transactions** | Add, edit, search, filter and sort, with merchant, notes and tags |
| 🎯 | **Budgets** | For the whole month and per category, with messages at 50%, 80% and 100% |
| 🪙 | **Safe to spend** | An estimate of how much you can spend per day until the month ends |
| 🐷 | **Savings goals** | A target, a date and how much to save each month |
| 🔄 | **Recurring payments** | Rent, bills and subscriptions, with reminders inside the app |
| 📈 | **Analytics** | Daily to yearly spending, savings rate and month-over-month changes |
| 🗓️ | **Calendar** | Income, expenses, payments due and savings on each day |
| 📱 | **Phone and dark mode** | Works on phone, tablet and computer, in light and dark |

**Categories:** Food · Groceries · Transport · Shopping · Bills & Recharge · Health ·
Entertainment · Transfers · Cash · Income · Other

## 📸 Screenshots

All data in these pictures is made up.

| Transactions | Budgets with alerts |
|:-:|:-:|
| <img src="docs/images/transactions.png" alt="Transaction list; one row is marked Not sure, with a Keep this link" width="420"> | <img src="docs/images/budgets.png" alt="Budget cards; Shopping is over its limit and the others show how much is left" width="420"> |
| **Analytics** | **Calendar** |
| <img src="docs/images/analytics.png" alt="Analytics with daily spending, income against expenses and savings" width="420"> | <img src="docs/images/calendar.png" alt="Calendar with income and expenses on each day, and the transactions of the chosen day" width="420"> |
| **Upload** | **Phone, dark mode** |
| <img src="docs/images/upload.png" alt="Upload result: 10 new transactions added" width="420"> | <img src="docs/images/mobile-dark.png" alt="Dashboard on a phone in dark mode" width="210"> |

## 🔧 How it works

```mermaid
flowchart LR
    U([User]) --> F["Frontend<br/>React + Vite"]
    F -->|/api| B["Backend<br/>Node.js + Express"]
    B --> D[("PostgreSQL<br/>Neon")]
    B -->|descriptions| M["ML service<br/>FastAPI + scikit-learn"]
    M -->|category + confidence| B
```

**How a category is chosen:**

```mermaid
flowchart TD
    A[New transaction] --> C{{"Cash or Income keyword?"}}
    C -->|Yes| K[Use that category]
    C -->|No| S{{"Is the model sure?"}}
    S -->|Yes| P[Use the model's category]
    S -->|"No, or service is down"| R{{"Any other keyword?"}}
    R -->|Yes| K
    R -->|No| N["Needs review:<br/>ask the user"]
```

If the ML service stops, the app keeps working with the keyword rules.

## 📈 Results

Each method was scored on the same 108 test notes, which were not used for training.

| Method | Accuracy | Macro F1 |
|---|:-:|:-:|
| Keyword rules only | 30.6% | 27.0% |
| Naive Bayes | 64.8% | 59.5% |
| Logistic Regression | 68.5% | 68.7% |
| Linear SVM | 67.6% | 67.9% |
| Linear SVM, calibrated (used in the app) | 71.3% | 70.5% |
| **Whole app: model + rules** | **75.0%** | **73.7%** |

*Accuracy* is the share of correct answers. *Macro F1* gives every category the same
importance, so small categories count as much as big ones.

> [!IMPORTANT]
> **These scores are provisional.** The labels have not been fully checked by a person
> yet. The data is short, hand-written notes from a public
> [Kaggle dataset](https://www.kaggle.com/datasets/prasad22/daily-transactions-dataset),
> not real bank statements, so results on a real statement may be different.

How the model was chosen, its mistakes and its limits: [docs/machine-learning.md](docs/machine-learning.md)

## 🧰 Tech stack

| Part | Built with |
|---|---|
| **Frontend** | React, Vite, React Router, Recharts, Lucide icons |
| **Backend** | Node.js, Express, Prisma, Zod, JWT, bcrypt |
| **ML service** | Python, FastAPI, scikit-learn |
| **Database** | PostgreSQL (Docker on a laptop, Neon online) |
| **Tests** | Jest, Supertest, pytest |
| **Hosting and CI/CD** | Vercel, GitHub Actions |

## 🚀 Run it on your computer

**You need:** [Node.js 26](https://nodejs.org), [Docker Desktop](https://www.docker.com/products/docker-desktop/)
(running) and [Python 3.14](https://www.python.org) (only for the ML service).

**1. Get the code**

```bash
git clone https://github.com/radhikaa06/smart-expense-categoriser.git
cd smart-expense-categoriser
```

**2. Make the settings files**

Copy `.env.example` to `.env`, and `backend/.env.example` to `backend/.env`. Then:

- choose a database password and write the same one in both files
- in `backend/.env`, set `JWT_SECRET` to a long random text

**3. Start the database and the backend**

```bash
docker compose up -d --wait
cd backend
npm install
npm run migrate:deploy
npm run dev
```

Check: http://localhost:4000/health shows `{"status":"ok","database":"connected"}`

**4. Start the frontend** in a second terminal, from the project folder

```bash
cd frontend
npm install
npm run dev
```

**5. Start the ML service** (optional) in a third terminal, from the project folder.
Without it, the app uses only the keyword rules.

```powershell
cd ml-service
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app:app --port 8000
```

On Mac or Linux, write `.venv/bin/python` in place of `.venv\Scripts\python`.

**6. Try it:** open http://localhost:5173, create an account and upload
[`sample-data/sample-statement.csv`](sample-data/sample-statement.csv), a made-up statement.

<details>
<summary><b>📄 Which CSV files work?</b></summary>

<br>

The first row must have these column names. `Reference No` is optional.

| Date | Description | Reference No | Debit | Credit |
|---|---|---|---|---|
| 01/12/2026 | UPI/DR/SAMPLE FOOD DELIVERY/order payment | REF000000000001 | 349.00 | |

- Dates like `15/01/2026` or `2026-01-15`
- Files up to 4 MB
- Without reference numbers, two identical payments on the same day count as one

</details>

## 🧪 Tests

```bash
cd backend
npm test
```

```powershell
cd ml-service
.venv\Scripts\python -m pytest
```

There are 84 backend tests and 11 ML service tests. One of them proves that a user cannot
see, edit or delete another user's data. GitHub Actions runs them on every push.

## 🔒 Privacy and security

- Passwords are stored only as bcrypt hashes.
- Each user can reach only their own transactions, budgets, goals and recurring payments.
- The ML service answers only requests that carry a secret key.
- UPI IDs, phone, account and reference numbers are masked before text is used for training.
- Secrets and real bank data are never stored in this repository.

> [!NOTE]
> This is a student project. To try the live app, please use the sample statement,
> not your real one.

## 📁 Project structure

```text
smart-expense-categoriser/
├── frontend/        React app
├── backend/         Express API, database schema, keyword rules, tests
├── ml-service/      FastAPI service, training code, saved model, tests
├── sample-data/     Made-up statement to try the app
├── docs/            Detailed guides and images
└── .github/         Tests on every push, daily check of the live app
```

## 📚 More documentation

| Page | About |
|---|---|
| [Machine learning](docs/machine-learning.md) | Data, model comparison, confidence, common mistakes |
| [Calculations](docs/calculations.md) | How every number on the dashboard is worked out |
| [API](docs/api.md) | All backend addresses, with an example answer |
| [Deployment](docs/deployment.md) | Vercel and Neon setup, limits, what to do when something fails |
| [ML service](ml-service/README.md) | Run, train and retrain the model |
| [Progress](PROGRESS.md) | What is done and what is next |

## 🧭 What is next

- [x] Login, transactions and CSV import
- [x] Keyword rules and machine learning model
- [x] Budgets and dashboard
- [x] Savings goals, recurring payments, analytics and calendar
- [x] Online, with automatic tests, deploys and a daily check
- [ ] Check all labels by hand and measure the scores again
- [ ] Test with 5 to 10 people and fix what they find
- [ ] Retrain the model with real corrections

---

<div align="center">

**BTech final year project** by [Radhika Agarwal](https://github.com/radhikaa06)

</div>
