# API

On a laptop the backend runs at `http://localhost:4000`. On the live website the
same paths start with `/api`.

| Method | Path | What it does | Login |
| ------ | ---- | ------------ | :---: |
| GET | `/health` | Is the backend up, and is the database connected | No |
| POST | `/auth/register` | Create an account | No |
| POST | `/auth/login` | Get a token, valid for 1 day | No |
| GET | `/transactions` | List transactions, see the filters below | Yes |
| POST | `/transactions` | Add one transaction | Yes |
| GET, PUT, DELETE | `/transactions/:id` | View, change or delete one. A new category is copied to other payments with the same name; `alsoChanged` says how many | Yes |
| POST | `/transactions/import` | Upload a PDF, Excel or CSV statement | Yes |
| POST | `/transactions/convert` | Get a statement back as CSV, nothing is saved | Yes |
| GET, POST | `/categories` | List the built-in and own categories, or add one | Yes |
| PUT, DELETE | `/categories/:id` | Rename an own category or change its words, or delete it | Yes |
| PUT | `/budgets` | Set a monthly limit for a category, or `Total` for the whole month | Yes |
| DELETE | `/budgets/:id` | Remove a limit | Yes |
| GET, POST | `/goals` | List or add savings goals | Yes |
| PUT, DELETE | `/goals/:id` | Change or delete a goal | Yes |
| POST | `/goals/:id/contributions` | Record money set aside for a goal | Yes |
| DELETE | `/goals/:id/contributions/:id` | Remove one record | Yes |
| GET, POST | `/recurring` | List or add recurring payments | Yes |
| PUT, DELETE | `/recurring/:id` | Change or delete one | Yes |
| POST | `/recurring/:id/cancel`, `/resume` | Stop or start it again | Yes |
| POST | `/recurring/:id/pay` | Mark one due date as paid | Yes |
| GET | `/insights/dashboard?month=2026-12` | Everything on the dashboard | Yes |
| GET | `/insights/budgets?month=2026-12` | Budgets with usage and alerts | Yes |
| GET | `/insights/analytics?from=2026-10-01&to=2026-12-31` | Analytics, up to 3 years | Yes |
| GET | `/insights/calendar?month=2026-12` | One entry per day | Yes |
| GET | `/reports/summary?month=2026-12` | Short totals of one month | Yes |
| GET | `/reports/months` | Months that have data | Yes |

Send the token as `Authorization: Bearer <token>`. Money is always whole paise:
`34900` means ₹349.00.

## Transaction filters

All are optional and can be combined: `month`, `from`, `to`, `category`,
`type` (`DEBIT` or `CREDIT`), `search` (description, merchant, notes or a tag)
and `sort` (`newest`, `oldest`, `highest`, `lowest`).

## Own categories

```json
{ "name": "Gym", "words": ["gym", "cult fit"] }
```

After saving, payments with one of the words move to the category. The answer
says how many were `moved`, and how many were `kept` because the user had sorted
them before. A new name is also written to payments, budgets and recurring
payments. `DELETE /categories/:id?moveTo=Food` moves the payments to another
category (`Other` if left out) and removes the budgets of the deleted one.

## Marking a recurring payment as paid

```json
{ "dueDate": "2026-12-26", "addTransaction": true }
```

The due date must be the current one. A second request for the same date gets
`409`, so a double click cannot add the payment twice.

## CSV upload

`POST /transactions/import` takes one `.pdf`, `.xlsx` or `.csv` file, up to 4 MB, in
a form field named `file`. A protected PDF also needs a `password` field; without
it the answer is 422 with the code `PDF_PASSWORD`. The password is not saved. Good rows are saved even if other rows are wrong.

```json
{ "totalRows": 10, "imported": 8, "duplicates": 1, "notPaid": 0, "failed": 1,
  "errors": [{ "row": 5, "message": "Debit is not a valid amount" }] }
```

A row is identified by its date, amount, type, description and reference number.
If the same statement is uploaded once as PDF and once as CSV, or a payment stands in
both a bank and a PhonePe statement, it is recognised by its UPI number. `notPaid`
counts failed payments, which are left out. If a statement has no reference numbers, two identical payments on the same day
are treated as one.
