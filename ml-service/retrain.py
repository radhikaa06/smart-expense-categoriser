"""Trains the same model again with extra rows and compares both.

The extra rows are user corrections, the synthetic rows from
prepare_synthetic.py or more labelled notes. The settings stay the same, so the comparison shows only
what the extra rows change.

Usage (from ml-service/):
    .venv/Scripts/python retrain.py ../data/train.csv ../data/corrections.csv \
        ../data/test.csv models models-new [more extra rows.csv ...]

The new model goes to its own folder. The running service keeps the old one
until a person reads the comparison and replaces it. Decide with the
cross-validation numbers. The test numbers are only for the report.
"""

import json
import sys
from pathlib import Path

import joblib
import numpy as np
import sklearn
from sklearn.base import clone
from sklearn.model_selection import RepeatedStratifiedKFold

from expense_ml.data import read_labelled
from expense_ml.models import SEED
from expense_ml.text import clean
from train import LIMITS, accepted, choose_limit, scores, with_confidence


def usable_corrections(corrections, train_labels, test_text):
    """Leaves out corrections that would make the comparison unfair.

    - Text that is also in the test data: the model would know the answer.
    - Categories the model does not have (Cash): too few rows to learn from.
    """
    in_test = {clean(text) for text in test_text}
    known = set(train_labels)
    return [
        (text, label)
        for text, label in zip(*corrections)
        if clean(text) and clean(text) not in in_test and label in known
    ]


# One split of a few hundred rows depends on luck, so we use many.
REPEATS = 8


def predict_unseen(model, text, labels, extra):
    """Predicts every original row with models that did not see that row.

    The extra rows are only used for learning and never for a score. They can
    be easier than real ones, and would make the scores look too good.

    Returns one table of probabilities per repeat.
    """
    folds = RepeatedStratifiedKFold(n_splits=5, n_repeats=REPEATS, random_state=SEED)
    tables = np.zeros((REPEATS, len(text), len(set(labels))))
    for number, (learn, check) in enumerate(folds.split(text, labels)):
        fitted = clone(model).fit(
            [text[i] for i in learn] + [row for row, _ in extra],
            [labels[i] for i in learn] + [label for _, label in extra],
        )
        tables[number // 5, check] = fitted.predict_proba([text[i] for i in check])
    return tables


def average_scores(labels, tables) -> dict:
    classes = sorted(set(labels))
    results = [scores(labels, with_confidence(table, classes)[0]) for table in tables]
    return {key: round(float(np.mean([result[key] for result in results])), 4) for key in results[0]}


def main(train_file, corrections_file, test_file, old_folder, new_folder, *more_files) -> dict:
    train_text, train_labels = read_labelled(train_file)
    test_text, test_labels = read_labelled(test_file)
    corrections = read_labelled(corrections_file)
    for file in more_files:
        text, labels = read_labelled(file)
        corrections = (corrections[0] + text, corrections[1] + labels)
    extra = usable_corrections(corrections, train_labels, test_text)
    print(f"Extra rows: {len(corrections[0])} in the file, {len(extra)} usable")
    if not extra:
        sys.exit("No usable rows, nothing to retrain")

    all_text = train_text + [text for text, _ in extra]
    all_labels = train_labels + [label for _, label in extra]

    old_model = joblib.load(old_folder / "model.joblib")
    new_model = clone(old_model)  # same settings, but untrained

    before = predict_unseen(old_model, train_text, train_labels, [])
    after = predict_unseen(new_model, train_text, train_labels, extra)
    predicted, confidence = with_confidence(after[0], sorted(set(train_labels)))
    limit = choose_limit([accepted(train_labels, predicted, confidence, step) for step in LIMITS])

    new_model.fit(all_text, all_labels)
    report = {
        "scikit_learn": sklearn.__version__,
        "train_rows": len(train_text),
        "extra_rows": len(extra),
        "test_rows": len(test_text),
        "old_model_cross_validation": average_scores(train_labels, before),
        "new_model_cross_validation": average_scores(train_labels, after),
        "old_model_on_test": scores(test_labels, old_model.predict(test_text)),
        "new_model_on_test": scores(test_labels, new_model.predict(test_text)),
        "review_limit": limit,
    }
    new_folder.mkdir(parents=True, exist_ok=True)
    joblib.dump(new_model, new_folder / "model.joblib", compress=3)
    (new_folder / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return report


if __name__ == "__main__":
    if len(sys.argv) < 6:
        sys.exit("Usage: retrain.py <train> <extra rows> <test> <old folder> <new folder> [more extra rows ...]")
    folders = [Path(argument) for argument in sys.argv[1:]]
    if folders[3].resolve() == folders[4].resolve():
        sys.exit("The new folder must be different from the old one")
    main(*folders)
