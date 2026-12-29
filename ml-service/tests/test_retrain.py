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


def test_retraining_learns_from_every_file_and_keeps_the_old_model(tmp_path):
    train = [(text, "Food") for text in FOOD] + [(text, "Transport") for text in RIDE]
    write(tmp_path / "train.csv", train)
    write(tmp_path / "test.csv", [("pizza", "Food"), ("auto", "Transport")])
    write(tmp_path / "corrections.csv", [(f"chaayos {word}", "Food") for word in "abcde"])
    write(tmp_path / "more.csv", [(f"metro {word}", "Transport") for word in "abcde"])
    old = calibrate(build("Linear SVM")).fit(*zip(*train))
    (tmp_path / "old").mkdir()
    joblib.dump(old, tmp_path / "old" / "model.joblib")
    before = (tmp_path / "old" / "model.joblib").read_bytes()

    report = retrain.main(
        tmp_path / "train.csv", tmp_path / "corrections.csv", tmp_path / "test.csv",
        tmp_path / "old", tmp_path / "new", tmp_path / "more.csv",
    )

    assert report["extra_rows"] == 10
    new = joblib.load(tmp_path / "new" / "model.joblib")
    assert list(new.predict(["chaayos", "metro"])) == ["Food", "Transport"]
    assert (tmp_path / "old" / "model.joblib").read_bytes() == before


def test_extra_rows_are_never_scored():
    text, labels = FOOD + RIDE, ["Food"] * 5 + ["Transport"] * 5
    model = calibrate(build("Linear SVM"))
    # Wrong labels in the extra rows must hurt the score of the original rows.
    good = retrain.predict_unseen(model, text * 2, labels * 2, [])
    bad = retrain.predict_unseen(model, text * 2, labels * 2, [(row, "Transport") for row in FOOD * 9])
    assert good.shape == bad.shape == (retrain.REPEATS, 20, 2)
    average = lambda tables: retrain.average_scores(labels * 2, tables)["accuracy"]
    assert average(bad) < average(good)
