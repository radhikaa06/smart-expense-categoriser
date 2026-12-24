"""Cleans a description before the model reads it."""

import re


def clean(description: str) -> str:
    """Lower case, letters only: "UPI/123/SWIGGY-Order" -> "upi swiggy order".

    Numbers are removed because an amount or a reference number says nothing
    about the category. The same function runs in training and in the service,
    so the model always sees text in the same form.
    """
    text = description.lower()
    # Masked parts such as <UPI_ID> or <NUMBER> carry no meaning either.
    text = re.sub(r"<[a-z_]+>", " ", text)
    text = re.sub(r"[^a-z]+", " ", text)
    return text.strip()
