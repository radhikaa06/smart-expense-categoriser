import prepare_synthetic as prepare


def test_repeated_texts_are_kept_once_and_categories_are_renamed():
    rows = [
        {"Counterparty_Name": "Pharmacy", "Transaction_Description": "Medicine", "Category": "Healthcare"},
        {"Counterparty_Name": "Pharmacy", "Transaction_Description": "medicine", "Category": "Healthcare"},
    ]
    assert prepare.unique(prepare.from_categories(rows)) == [("Pharmacy Medicine", "Health")]


def test_only_the_phrase_is_used_when_the_shop_is_random():
    rows = [
        {"Counterparty": "Food Shop", "Raw_Description": "Recharge paid to Food Shop", "Category_Label": "RECHARGE"},
        {"Counterparty": "Food Shop", "Raw_Description": "UPI mandate paused for Food Shop", "Category_Label": "MANDATE"},
    ]
    assert list(prepare.from_kinds(rows)) == [("Recharge paid", "Bills & Recharge")]


def test_only_names_with_a_clear_category_are_used():
    rows = [{"Counterparty_Name": "Zomato", "Note": "Electricity bill"}, {"Counterparty_Name": "Local Shop"}]
    assert list(prepare.from_names(rows)) == [("Zomato", "Food")]
