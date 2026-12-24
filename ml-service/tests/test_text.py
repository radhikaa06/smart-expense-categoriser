from expense_ml.text import clean


def test_removes_numbers_and_signs():
    assert clean("UPI/1234/SWIGGY-Order") == "upi swiggy order"


def test_removes_masked_parts():
    assert clean("milk <UPI_ID> <NUMBER>") == "milk"


def test_text_without_letters_becomes_empty():
    assert clean("12345 / 99") == ""
