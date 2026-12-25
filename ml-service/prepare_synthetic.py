"""Turns three synthetic UPI files into extra training rows.

Usage (from ml-service/):
    .venv/Scripts/python prepare_synthetic.py <1000 rows> <500 rows> <248 rows> ../data/synthetic.csv

The files are computer-made, so only the parts whose text and category belong
together are used:
1. 1000 rows: a shop or person, a note and a category. Repeated texts are
   kept once, because a copy teaches nothing new.
2. 500 rows: the category is a kind of payment, and the shop beside it is
   random ("Recharge paid to Food Delivery"). Only the phrase is used.
3. 248 rows: no category, and the notes are random. Only the names are used,
   with the category that the name itself shows.
"""

import csv
import re
import sys
from pathlib import Path

from expense_ml.text import clean

# Names in the 1000-row file -> categories of this app.
CATEGORY_NAMES = {
    "Person": "Transfers",
    "Food": "Food",
    "Shopping": "Shopping",
    "Bills": "Bills & Recharge",
    "Transport": "Transport",
    "Groceries": "Groceries",
    "Lifestyle": "Other",
    "Healthcare": "Health",
    "Entertainment": "Entertainment",
}

# Kinds of payment in the 500-row file that clearly fit one category. Other
# kinds (mandate, dispute, failed, loan) say nothing about the category.
KIND_NAMES = {
    "BILL": "Bills & Recharge",
    "RECHARGE": "Bills & Recharge",
    "INSURANCE": "Bills & Recharge",
    "TRAVEL": "Transport",
    "DONATION": "Transfers",
    "SALARY": "Income",
    "CASHBACK": "Income",
    "INTEREST": "Income",
    "REWARD": "Income",
    "REFUND": "Income",
}

# Names in the 248-row file whose category is clear from the name.
SHOP_NAMES = {
    "Zomato": "Food",
    "Swiggy": "Food",
    "Jaipur Coffee House": "Food",
    "Tea Stall": "Food",
    "Shree Balaji Kirana": "Groceries",
    "QuickBasket": "Groceries",
    "Airtel Payments": "Bills & Recharge",
    "JioFiber": "Bills & Recharge",
    "JVVNL Electricity": "Bills & Recharge",
    "City Medical Store": "Health",
    "Jaipur Metro": "Transport",
    "Book Store": "Shopping",
    "Streaming Service": "Entertainment",
}


def read(path: Path) -> list[dict]:
    with open(path, encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def from_categories(rows):
    for row in rows:
        text = f"{row['Counterparty_Name']} {row['Transaction_Description']}"
        yield text, CATEGORY_NAMES[row["Category"]]


def from_kinds(rows):
    for row in rows:
        if row["Category_Label"] in KIND_NAMES:
            # "Recharge paid to Sana Khan" -> "Recharge paid"
            phrase = re.sub(r"\s+(to|from|by|for)$", "", row["Raw_Description"].replace(row["Counterparty"], "").strip())
            yield phrase, KIND_NAMES[row["Category_Label"]]


def from_names(rows):
    for row in rows:
        name = row["Counterparty_Name"]
        if name in SHOP_NAMES:
            yield name, SHOP_NAMES[name]


def unique(pairs):
    """Keeps every cleaned text once."""
    seen = {}
    for text, category in pairs:
        seen.setdefault(clean(text), (text, category))
    return list(seen.values())


def main(categories_file, kinds_file, names_file, output) -> list[tuple[str, str]]:
    parts = [
        unique(from_categories(read(categories_file))),
        unique(from_kinds(read(kinds_file))),
        unique(from_names(read(names_file))),
    ]
    rows = unique(pair for part in parts for pair in part)
    with open(output, "w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["description", "category"])
        writer.writerows(rows)
    print(f"Different texts per file: {[len(part) for part in parts]}, saved {len(rows)}")
    return rows


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit("Usage: prepare_synthetic.py <1000 rows> <500 rows> <248 rows> <output.csv>")
    main(*[Path(argument) for argument in sys.argv[1:]])
