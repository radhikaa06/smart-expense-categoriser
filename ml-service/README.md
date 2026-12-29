# ML service

A small Python service. It gets transaction descriptions and answers with a
category, a confidence from 0 to 1, and `sure` (is the confidence high enough).

| File | Job |
| ---- | --- |
| `expense_ml/text.py` | Cleans a description (used in training and in the service) |
| `expense_ml/data.py` | Reads the labelled CSV files |
| `expense_ml/models.py` | The three models we compare |
| `train.py` | Trains, compares, picks the confidence limit, saves the model |
| `retrain.py` | Trains again with extra rows and compares old and new |
| `prepare_synthetic.py` | Cleans three synthetic UPI files into extra training rows |
| `app.py` | The FastAPI service |
| `models/` | The saved model and its scores |

## Run it (Windows PowerShell, from `ml-service/`)

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app:app --port 8000
```

Tests: `.venv\Scripts\python -m pytest`

Train again: `.venv\Scripts\python train.py ..\data\train.csv ..\data\test.csv models`

## Retrain with synthetic rows and more notes

`extra-notes.csv` holds the notes of the source file that are not in
`to-check.csv`. Read it before training: correct the labels and remove names.
The saved model was made with these commands after `train.py`:

```powershell
.venv\Scripts\python prepare_synthetic.py <1000 rows.csv> <500 rows.csv> <248 rows.csv> ..\data\synthetic.csv
node ..\backend\scripts\suggest-labels.js <Daily Household Transactions.csv> ..\data\extra-notes.csv ..\data\to-check.csv
.venv\Scripts\python retrain.py ..\data\train.csv ..\data\synthetic.csv ..\data\test.csv models models-new ..\data\extra-notes.csv
```

## Retrain with corrections

```powershell
npm --prefix ..\backend run corrections:export -- ..\data\train.csv ..\data\corrections.csv
.venv\Scripts\python retrain.py ..\data\train.csv ..\data\corrections.csv ..\data\test.csv models models-new
```

Read `corrections.csv` first: a common first name can still be in it. The new
model is saved in `models-new/` and the service keeps using `models/` until
you replace it. No real corrections exist yet, so there is no retrain score.
