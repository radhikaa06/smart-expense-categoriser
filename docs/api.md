# API

On a laptop the backend runs at `http://localhost:4000`. On the live website the
same paths start with `/api`.

| Method | Path | What it does | Login |
| ------ | ---- | ------------ | :---: |
| GET | `/health` | Is the backend up, and is the database connected | No |
| POST | `/auth/register` | Create an account | No |
| POST | `/auth/login` | Get a token, valid for 1 day | No |
| GET | `/transactions?month=2026-12` | List transactions | Yes |
| POST | `/transactions` | Add one transaction | Yes |
| GET, PUT, DELETE | `/transactions/:id` | View, change or delete one | Yes |
| POST | `/transactions/import` | Upload a CSV file | Yes |
| PUT | `/budgets` | Set a monthly limit for a category | Yes |
| DELETE | `/budgets/:id` | Remove a limit | Yes |
| GET | `/reports/summary?month=2026-12` | Numbers for the dashboard | Yes |
| GET | `/reports/months` | Months that have data | Yes |
| GET | `/reports/categories` | The category list | No |

Send the token as `Authorization: Bearer <token>`. Money is always whole paise:
`34900` means ₹349.00.

## CSV upload

`POST /transactions/import` takes one `.csv` file, up to 4 MB, in a form field
named `file`. Good rows are saved even if other rows are wrong.

```json
{ "totalRows": 10, "imported": 8, "duplicates": 1, "failed": 1,
  "errors": [{ "row": 5, "message": "Debit is not a valid amount" }] }
```

A row is identified by its date, amount, type, description and reference number.
If a statement has no reference numbers, two identical payments on the same day
are treated as one.
