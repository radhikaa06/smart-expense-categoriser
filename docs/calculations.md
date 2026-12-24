# How the numbers are calculated

Every number comes from the user's own rows in the database. The calculations are
in [`backend/src/services`](../backend/src/services) and are tested in
[`analytics.test.js`](../backend/tests/analytics.test.js).

| Number | How it is worked out |
|---|---|
| **Total balance** | All income minus all expenses in the app. It is not the bank balance, because the app does not know what was in the account before the first transaction |
| **Savings** | Income minus expenses of the month |
| **Savings rate** | Savings ÷ income. Not shown when there is no income |
| **Budget used** | Spending ÷ limit. The message changes at 50%, 80% and 100% |
| **Compared with last month** | A running month is compared with the same days of the month before. 1 to 24 December is compared with 1 to 24 November, not with all of November |
| **Compared with the period before** | On the analytics page, 90 days are compared with the 90 days before them |
| **Average per month** (recurring) | A weekly payment × 52 ÷ 12, a yearly payment ÷ 12 |

If there is nothing to compare with, the app says so and shows no percentage.

## Safe to spend per day

```text
(left in the monthly budget
 − recurring payments still due this month
 − money still to save for goals this month) ÷ days left, today included
```

Example: ₹12,000 left, no payments or goals, 15 days left: ₹800 a day.
If the result is below zero, the app shows ₹0 and explains why.

This is a budgeting estimate. It does not guarantee that a purchase is affordable.

## Savings goals

```text
save each month = what was missing on the 1st of this month ÷ months left, this month included
```

Money set aside for a goal is still the user's money, so it is not an expense.

## Recurring payments

- The app never adds a payment by itself. The user marks it as paid and chooses
  whether to add a transaction. If the payment will come with the next bank
  statement, "only mark it as paid" avoids counting it twice.
- The app cannot recognise that a payment added here is the same as a line in a
  statement uploaded later.
- A payment on the 31st moves to the last day of a short month, then back to the 31st.
