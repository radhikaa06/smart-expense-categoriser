"""Trains the same model again with user corrections and compares both.

Usage (from ml-service/):
    .venv/Scripts/python retrain.py ../data/train.csv ../data/corrections.csv \
        ../data/test.csv models models-new

The new model goes to its own folder. The running service keeps the old one
until a person reads the comparison and replaces it.
"""

import json
import sys
from pathlib import Path

import joblib
import sklearn
from sklearn.base import clone
from sklearn.model_selection import StratifiedKFold, cross_val_predict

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


def main(train_file, corrections_file, test_file, old_folder, new_folder) -> dict:
    train_text, train_labels = read_labelled(train_file)
    test_text, test_labels = read_labelled(test_file)
    corrections = read_labelled(corrections_file)
    extra = usable_corrections(corrections, train_labels, test_text)
    print(f"Corrections: {len(corrections[0])} in the file, {len(extra)} usable")
    if not extra:
        sys.exit("No usable corrections, nothing to retrain")

    all_text = train_text + [text for text, _ in extra]
    all_labels = train_labels + [label for _, label in extra]

    old_model = joblib.load(old_folder / "model.joblib")
    new_model = clone(old_model)  # same settings, but untrained

    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    probabilities = cross_val_predict(
        new_model, all_text, all_labels, cv=folds, method="predict_proba"
    )
    predicted, confidence = with_confidence(probabilities, sorted(set(all_labels)))
    limit = choose_limit([accepted(all_labels, predicted, confidence, step) for step in LIMITS])

    new_model.fit(all_text, all_labels)
    report = {
        "scikit_learn": sklearn.__version__,
        "train_rows": len(train_text),
        "corrections_used": len(extra),
        "test_rows": len(test_text),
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
    if len(sys.argv) != 6:
        sys.exit("Usage: retrain.py <train> <corrections> <test> <old folder> <new folder>")
    folders = [Path(argument) for argument in sys.argv[1:]]
    if folders[3].resolve() == folders[4].resolve():
        sys.exit("The new folder must be different from the old one")
    main(*folders)
