import csv

import joblib

import retrain
from expense_ml.models import build, calibrate

# Made-up rows. They only check that the steps work, never how good a model is.
FOOD = ["pizza meal", "veg pizza", "pizza slice", "pizza box", "hot pizza"]
RIDE = ["auto ride", "auto fare", "auto home", "city auto", "night auto"]


def write(path, rows):
    with open(path, "w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["description", "type", "category"])
        writer.writerows([text, "DEBIT", label] for text, label in rows)


def test_corrections_that_leak_or_are_unknown_are_left_out():
    corrections = (["Milk 2", "chaayos", "atm", "123"], ["Food", "Food", "Cash", "Food"])
    assert retrain.usable_corrections(corrections, ["Food"], ["milk 1"]) == [("chaayos", "Food")]


def test_retraining_learns_a_new_word_and_keeps_the_old_model(tmp_path):
    train = [(text, "Food") for text in FOOD] + [(text, "Transport") for text in RIDE]
    write(tmp_path / "train.csv", train)
    write(tmp_path / "test.csv", [("pizza", "Food"), ("auto", "Transport")])
    write(tmp_path / "corrections.csv", [(f"chaayos {word}", "Food") for word in "abcde"])
    old = calibrate(build("Linear SVM")).fit(*zip(*train))
    (tmp_path / "old").mkdir()
    joblib.dump(old, tmp_path / "old" / "model.joblib")
    before = (tmp_path / "old" / "model.joblib").read_bytes()

    report = retrain.main(
        tmp_path / "train.csv", tmp_path / "corrections.csv", tmp_path / "test.csv",
        tmp_path / "old", tmp_path / "new",
    )

    assert report["corrections_used"] == 5
    new = joblib.load(tmp_path / "new" / "model.joblib")
    assert new.predict(["chaayos"])[0] == "Food"
    assert (tmp_path / "old" / "model.joblib").read_bytes() == before
