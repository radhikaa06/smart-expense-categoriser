"""Reads the labelled CSV files made by backend/scripts/split-data.js."""

import csv
from pathlib import Path


def read_labelled(path: Path) -> tuple[list[str], list[str]]:
    """Returns two lists of the same length: descriptions and categories."""
    with open(path, encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    return [row["description"] for row in rows], [row["category"] for row in rows]
