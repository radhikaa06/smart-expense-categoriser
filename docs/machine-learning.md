# Machine learning

How transactions get a category, how it was measured, and what the limits are.

## Data tools

Tools for the labelled data, run from `backend/`:

- `npm run data:split -- <labelled.csv> <folder>` makes a train file and a
  fixed 20% test file (same category mix, seed 42).
- `npm run rules:evaluate -- <test.csv>` prints accuracy, macro F1, scores
  per category and the confusion matrix.

Identifiers (UPI ids, phone, account and reference numbers) are masked
before any statement text is used as data.

## Keyword rule scores (provisional)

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

## Models (provisional)

A Python service (`ml-service/`) gives a category and a confidence. Same 108
test notes for everyone, and the same limits as above: unchecked labels,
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
See [ml-service/README.md](../ml-service/README.md) for training and retraining.
