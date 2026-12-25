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
| Linear SVM, calibrated | 71.3% | 70.5% |
| The same, trained with 184 synthetic rows (saved model) | 72.2% | 69.6% |
| Whole app: saved model + rules | 76.9% | 75.2% |

- **Why Linear SVM:** it had the best macro F1 in cross-validation on the train
  part (63.9%, Logistic Regression 63.4%). The two are very close. The choice
  was made on train, not on the test scores above.
- **Calibration:** an SVM gives a distance, not a chance. Calibration turns it
  into a confidence.
- **Confidence limit 0.40:** the lowest limit where at least 80% of the accepted
  answers were right on train. On test the app filled in 73% of the rows by
  itself and 90% of those were right. The rest go to "Needs review".
- **Common mistakes:** words never seen in training (medicine names go to
  Shopping, but with low confidence), and dishes sold by weight (sweets "half
  kg" go to Groceries).

## Synthetic training rows

Three computer-made UPI files (1,000, 500 and 248 rows) were cleaned with
`ml-service/prepare_synthetic.py`. Only 184 rows are used:

- **1,000 rows:** they contain only 161 different texts, so copies are dropped.
- **500 rows:** the shop beside each payment is random ("Recharge paid to Food
  Delivery"), so only 10 phrases such as "Recharge paid" are kept.
- **248 rows:** there is no category and the notes are random (Zomato with
  "Electricity bill"), so only 13 clear shop names are kept.

The model and its settings stayed the same, only the rows were added. Each
number is the average of 8 rounds of 5-fold cross-validation on the 432 notes.
Synthetic rows are only learned from and never scored.

| Trained with | Accuracy | Macro F1 |
| ------------ | -------- | -------- |
| Notes only | 59.0% | 59.6% |
| Notes + synthetic rows | 61.1% | 61.1% |

- **The gain is small.** On the 108 test notes the model alone gets one more
  note right, and its macro F1 is about one point lower.
- **Letter groups were rejected.** A model that reads groups of letters scored
  higher on notes, but on real statements it put names of people under Food or
  Groceries with high confidence.
- **The test notes were seen several times** while these versions were compared,
  so they are no longer a fully unseen exam. The choice was made with
  cross-validation. New labelled rows are needed for a clean final score.

How the app decides: a Cash or Income keyword wins first (the model has never
seen Cash and does not know if money came in or went out), then the model if it
is sure, then any other keyword, and otherwise the user is asked. If the ML
service is down, only the rules are used.

What the user taught the app comes before all of this: first their choice for the
same shop or person, then the words of their own categories. The model cannot
predict an own category, because it never saw an example of it. Payments in own
categories are left out of `corrections:export` for the same reason, and because
the names are private.

Commands from `backend/` (the ML service must be running for the first one):
`npm run app:evaluate -- ../data/test.csv` and `npm run corrections:export`.
See [ml-service/README.md](../ml-service/README.md) for training and retraining.
