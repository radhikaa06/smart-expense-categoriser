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

## Label changes on 2026-12-30

The scores up to 2026-12-25 used a train and a test file that were made before
four label rules were decided: packed food is Groceries, insurance is Bills &
Recharge, vehicle instalments are Transport, gifts and contributions are
Transfers. 12 labels were corrected (9 train, 3 test) and the same notes stay in
train and test. Every score below was measured again, except where a date is
given. Old and new scores must not be compared, because the exam changed.

## Keyword rule scores (provisional)

| Rules | Test accuracy | Test macro F1 |
| ----- | ------------- | ------------- |
| Before tuning (old labels) | 23.1% | 18.5% |
| After adding keywords found in the train part (old labels) | 30.6% | 27.0% |
| The same rules, corrected labels | 27.8% | 26.2% |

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
| Keyword rules | 27.8% | 26.2% |
| Naive Bayes | 69.4% | 67.0% |
| Logistic Regression | 66.7% | 67.2% |
| Linear SVM | 66.7% | 67.2% |
| Linear SVM, calibrated | 69.4% | 69.5% |
| Trained with 184 synthetic rows | 72.2% | 69.5% |
| Trained with 184 synthetic rows and 317 more notes (saved model) | 72.2% | 68.6% |
| Whole app: saved model + rules | 75.0% | 71.7% |

- **Why Linear SVM:** it had the best macro F1 in cross-validation on the train
  part (60.8%, Logistic Regression 60.3%, Naive Bayes 56.7%). The first two are
  very close. The choice was made on train, not on the test scores above. The
  saved model keeps its first settings (single words, C = 3), so that each
  retraining changes only the rows.
- **Calibration:** an SVM gives a distance, not a chance. Calibration turns it
  into a confidence.
- **Confidence limit 0.35:** the lowest limit where at least 80% of the accepted
  answers were right on train. On test the app filled in 81% of the rows by
  itself and 85% of those were right. The rest go to "Needs review".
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
number is the average of 8 rounds of 5-fold cross-validation on the 432 notes
(measured on 2026-12-25 with the old labels). Synthetic rows are only learned from and never scored.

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

## More notes from the same source

An error analysis on the training notes showed that 27% of them had no word the
model knew. Only 21% of those were right, and they were 55% of all mistakes. So
more words were needed, not another model.

The first list was limited to 75-90 notes in each large category. The other notes
of the same Kaggle file were not used: 320 notes, none of them in train or test.
After these changes, 317 are left as extra training rows:

- 8 labels were changed to fit similar training notes, and 2 notes with things
  from two categories were removed.
- Names were removed. "Gupta bhel" had taught the model that every Gupta is Food.
  A test now checks that names are not taken for a shop.

Same model and settings, average of 8 rounds of 5-fold cross-validation on the
432 notes, corrected labels:

| Trained with | Model accuracy | Model macro F1 | App accuracy | App macro F1 |
| ------------ | -------------- | -------------- | ------------ | ------------ |
| Notes + synthetic | 62.2% | 63.5% | 63.7% | 59.5% |
| Notes + synthetic + 317 notes | 67.3% | 66.5% | 68.5% | 61.6% |

- **The gain is clear here:** the worst of the 8 rounds with the extra notes
  (67.4% for the app) is better than the best round without them (66.0%).
- **Not on the 108 test notes:** the app that was live before and the new one both
  get 75.0%. The new one asks less often (fills in 81% instead of 73%), and more of
  its answers without asking are wrong (13 instead of 10 notes).
- **Only large categories gained.** Food, Groceries and Shopping went up by 8 to 10
  points of F1. Transfers went down by 4, and it has very few examples. The new
  notes have nothing for Bills, Income, Entertainment, Transfers or Health.
- The keywords were found in the same training notes, so the app columns are only
  good for comparing the two rows.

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
