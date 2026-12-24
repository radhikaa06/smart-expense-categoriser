"""Category service. Node sends descriptions and gets categories back.

Run from ml-service/:
    .venv/Scripts/python -m uvicorn app:app --port 8000
"""

import json
from pathlib import Path
from typing import Annotated

import joblib
from fastapi import FastAPI
from pydantic import BaseModel, StringConstraints, Field

MODEL_FOLDER = Path(__file__).parent / "models"

# Loaded once when the service starts, not on every request.
# joblib files can run code when opened, so only load files we made ourselves.
model = joblib.load(MODEL_FOLDER / "model.joblib")
report = json.loads((MODEL_FOLDER / "report.json").read_text(encoding="utf-8"))
REVIEW_LIMIT = report["review_limit"]

app = FastAPI(title="Expense category service")

Description = Annotated[str, StringConstraints(max_length=255)]


class PredictRequest(BaseModel):
    descriptions: list[Description] = Field(min_length=1, max_length=1000)


class Prediction(BaseModel):
    category: str
    confidence: float
    # False: the confidence is below the limit, so a person should look.
    sure: bool


class PredictResponse(BaseModel):
    predictions: list[Prediction]


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/predict")
def predict(request: PredictRequest) -> PredictResponse:
    """One prediction for each description, in the same order."""
    predictions = []
    # One row per description, one probability per category.
    for row in model.predict_proba(request.descriptions):
        best = row.argmax()
        confidence = float(row[best])
        predictions.append(
            Prediction(
                category=str(model.classes_[best]),
                confidence=round(confidence, 4),
                sure=confidence >= REVIEW_LIMIT,
            )
        )
    return PredictResponse(predictions=predictions)
