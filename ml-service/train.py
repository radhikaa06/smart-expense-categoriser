"""Trains, compares and saves the category model.

Usage (from ml-service/):
    .venv/Scripts/python train.py ../data/train.csv ../data/test.csv models

Order of work, so that the test data stays an honest exam:
1. Choose settings and the best model with cross-validation on TRAIN only.
2. Choose the confidence limit on TRAIN only.
3. Look at TEST once, at the end.
"""

import json
import sys
from collections import Counter
from pathlib import Path

import joblib
import numpy as np
import sklearn
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_predict

from expense_ml.data import read_labelled
from expense_ml.models import CLASSIFIER_OPTIONS, SEED, build, calibrate, options

# Answers above the confidence limit should be right at least this often.
TARGET_ACCURACY = 0.80
LIMITS = [round(0.20 + step * 0.05, 2) for step in range(15)]


def scores(actual, predicted) -> dict:
    return {
        "accuracy": round(float(accuracy_score(actual, predicted)), 4),
        "macro_f1": round(float(f1_score(actual, predicted, average="macro", zero_division=0)), 4),
    }


def accepted(actual, predicted, confidence, limit) -> dict:
    """How good are the answers at or above one confidence limit?"""
    keep = confidence >= limit
    right = (np.array(actual) == predicted)[keep]
    return {
        "limit": limit,
        "share_accepted": round(float(keep.mean()), 4),
        "accuracy_accepted": round(float(right.mean()), 4) if keep.any() else None,
    }


def choose_limit(table: list[dict]) -> float:
    """The lowest limit that reaches the target, so fewer rows need review."""
    for row in table:
        if row["accuracy_accepted"] is not None and row["accuracy_accepted"] >= TARGET_ACCURACY:
            return row["limit"]
    return table[-1]["limit"]


def with_confidence(probabilities, classes):
    best = probabilities.argmax(axis=1)
    return np.array(classes)[best], probabilities[np.arange(len(best)), best]


def main(train_file: Path, test_file: Path, output: Path) -> None:
    train_text, train_labels = read_labelled(train_file)
    test_text, test_labels = read_labelled(test_file)
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)

    print(f"Train {len(train_text)} rows, test {len(test_text)} rows\n")

    # 1. Best settings for every model, using TRAIN only.
    searches = {}
    for name in CLASSIFIER_OPTIONS:
        search = GridSearchCV(build(name), options(name), scoring="f1_macro", cv=folds, n_jobs=2)
        search.fit(train_text, train_labels)
        searches[name] = search
        print(f"{name}: cross-validation macro F1 {search.best_score_:.3f} {search.best_params_}")

    best_name = max(searches, key=lambda name: searches[name].best_score_)
    print(f"\nBest on train: {best_name}")

    # 2. A version that gives probabilities. Every train row is predicted by a
    #    model that did not see that row, so these confidences are honest.
    best_model = searches[best_name].best_estimator_
    final = calibrate(best_model) if best_name == "Linear SVM" else best_model
    probabilities = cross_val_predict(
        final, train_text, train_labels, cv=folds, method="predict_proba"
    )
    classes = sorted(set(train_labels))
    predicted, confidence = with_confidence(probabilities, classes)
    limit_table = [accepted(train_labels, predicted, confidence, limit) for limit in LIMITS]
    limit = choose_limit(limit_table)
    print("\nConfidence limits (train, out of fold):")
    for row in limit_table:
        print(f"  {row}{'  <- chosen' if row['limit'] == limit else ''}")

    # 3. The test data, once.
    final.fit(train_text, train_labels)
    comparison = {
        name: {
            "cv_macro_f1": round(float(search.best_score_), 4),
            "settings": {key: str(value) for key, value in search.best_params_.items()},
            **scores(test_labels, search.predict(test_text)),
        }
        for name, search in searches.items()
    }
    predicted, confidence = with_confidence(final.predict_proba(test_text), final.classes_)
    chosen = {
        "model": f"{best_name} (calibrated)" if best_name == "Linear SVM" else best_name,
        **scores(test_labels, predicted),
        "above_limit": accepted(test_labels, predicted, confidence, limit),
    }

    print("\nTest scores:")
    for name, result in comparison.items():
        print(f"  {name}: accuracy {result['accuracy']:.1%}, macro F1 {result['macro_f1']:.1%}")
    print(f"  Saved model: {chosen}")
    print("\n" + classification_report(test_labels, predicted, zero_division=0))

    labels = sorted(set(test_labels) | set(predicted))
    matrix = confusion_matrix(test_labels, predicted, labels=labels)
    print("Confusion matrix (row = true, column = predicted):")
    print(" " * 18 + " ".join(label[:6].rjust(6) for label in labels))
    for label, row in zip(labels, matrix):
        print(label.ljust(18) + " ".join(str(value).rjust(6) for value in row))

    print("\nWrong answers on test, most confident first:")
    mistakes = [
        (float(sure), text, actual, guess)
        for text, actual, guess, sure in zip(test_text, test_labels, predicted, confidence)
        if actual != guess
    ]
    for sure, text, actual, guess in sorted(mistakes, reverse=True):
        print(f"  {sure:.2f}  {text!r}: {actual} -> {guess}")

    output.mkdir(parents=True, exist_ok=True)
    joblib.dump(final, output / "model.joblib", compress=3)
    report = {
        "scikit_learn": sklearn.__version__,
        "train_rows": len(train_text),
        "test_rows": len(test_text),
        "train_rows_per_category": dict(sorted(Counter(train_labels).items())),
        "comparison_on_test": comparison,
        "saved_model": chosen,
        "review_limit": limit,
        "limits_on_train": limit_table,
        "confusion_labels": labels,
        "confusion_matrix": matrix.tolist(),
    }
    (output / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"\nSaved {output / 'model.joblib'} and report.json")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit("Usage: python train.py <train.csv> <test.csv> <output folder>")
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
