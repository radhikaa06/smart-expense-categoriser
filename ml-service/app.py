"""Category service. Node sends descriptions and gets categories back.

Run from ml-service/:
    .venv/Scripts/python -m uvicorn app:app --port 8000
"""

import json
import os
import secrets
from pathlib import Path
from typing import Annotated

import joblib
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, StringConstraints, Field

MODEL_FOLDER = Path(__file__).parent / "models"

# Loaded once when the service starts, not on every request.
# joblib files can run code when opened, so only load files we made ourselves.
model = joblib.load(MODEL_FOLDER / "model.joblib")
report = json.loads((MODEL_FOLDER / "report.json").read_text(encoding="utf-8"))
REVIEW_LIMIT = report["review_limit"]

# A shared secret between Node and this service, so strangers cannot use it.
# On a laptop it may stay empty. On Vercel (which sets VERCEL) it must exist:
# stopping here is better than running an open service by mistake.
API_KEY = os.environ.get("ML_API_KEY", "")
if os.environ.get("VERCEL") and not API_KEY:
    raise RuntimeError("ML_API_KEY is missing")

app = FastAPI(title="Expense category service")


def check_key(x_api_key: Annotated[str, Header()] = "") -> None:
    """Runs before /predict. FastAPI reads the X-API-Key header for us."""
    # compare_digest takes the same time for every wrong key, so the time of
    # the answer gives no hint about the right one.
    if API_KEY and not secrets.compare_digest(x_api_key.encode(), API_KEY.encode()):
        raise HTTPException(status_code=401, detail="Wrong or missing key")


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


@app.post("/predict", dependencies=[Depends(check_key)])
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
