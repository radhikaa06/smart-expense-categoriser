from fastapi.testclient import TestClient

import app as service
from app import REVIEW_LIMIT, app

client = TestClient(app)

# The same list as CATEGORIES in the Node backend. Cash is missing on purpose:
# the training data has no Cash rows.
KNOWN = {
    "Food", "Groceries", "Transport", "Shopping", "Bills & Recharge",
    "Health", "Entertainment", "Transfers", "Income", "Other",
}


def predict(*descriptions):
    response = client.post("/predict", json={"descriptions": list(descriptions)})
    assert response.status_code == 200
    return response.json()["predictions"]


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_one_answer_per_description_in_order():
    answers = predict("veg fried rice", "mobile recharge", "auto to station")
    assert [answer["category"] for answer in answers] == ["Food", "Bills & Recharge", "Transport"]


def test_answers_have_a_known_category_and_a_valid_confidence():
    for answer in predict("milk", "hair cut", "something new"):
        assert answer["category"] in KNOWN
        assert 0 <= answer["confidence"] <= 1
        assert answer["sure"] == (answer["confidence"] >= REVIEW_LIMIT)


def test_unknown_words_are_not_sure():
    assert [answer["sure"] for answer in predict("zzqx wvvk", "12345")] == [False, False]


def test_names_of_people_are_not_a_shop():
    # A note such as "Gupta bhel" in the training data once made every Gupta "Food".
    first = ["Aarav", "Priya", "Ramesh", "Fatima", "Joseph", "Gurpreet"]
    last = ["Sharma", "Gupta", "Patel", "Khan", "Singh", "Reddy", "Nair", "Das"]
    for answer in predict(*[f"{a} {b}" for a in first for b in last]):
        assert not answer["sure"] or answer["category"] == "Transfers"


def test_key_is_needed_when_it_is_set(monkeypatch):
    monkeypatch.setattr(service, "API_KEY", "right-key")
    body = {"descriptions": ["milk"]}
    assert client.post("/predict", json=body).status_code == 401
    assert client.post("/predict", json=body, headers={"X-API-Key": "wrong"}).status_code == 401
    assert client.post("/predict", json=body, headers={"X-API-Key": "right-key"}).status_code == 200
    # Monitoring needs no key.
    assert client.get("/health").status_code == 200


def test_wrong_input_is_rejected():
    for body in ({}, {"descriptions": []}, {"descriptions": ["a" * 256]}, {"descriptions": ["a"] * 1001}):
        assert client.post("/predict", json=body).status_code == 422
