# Kaggle Tabular Clinical Risk Pipeline (Optional)

This module provides an optional, reproducible training and inference pipeline for structured clinical tabular datasets (for example, cardiovascular, diabetes, or liver/kidney datasets from Kaggle).

> **Educational Disclaimer**: Models trained with this pipeline are strictly for educational and decision-support analytics. They are **not** validated medical devices and must never be used as a substitute for licensed clinical diagnosis or treatment.

## Key Design Guarantees

1. **Leak-Free Splitting**: Uses group/patient-aware splits (`--group-col`) so observations from the same patient never cross between train, validation, and test folds.
2. **Train-Only Imputation + Missingness Indicators**: Computes medians and scaling parameters strictly on the training split and encodes explicit `<feature>_missing` binary flags.
3. **Calibrated Baselines + Optional GBDTs**: Trains an L2-regularized Logistic Regression with Platt calibration (`model.json`, usable with zero heavy runtime dependencies) and optionally trains calibrated LightGBM / XGBoost models (`model.joblib`) when installed.
4. **No Fabricated Features at Inference**: `predict_optional_tabular_risk` inspects only canonical features present in the parsed report; if fewer than `min_present_features` are available, it cleanly skips scoring instead of inventing defaults.

## Usage

Install optional ML dependencies:

```bash
pip install -r backend/ml/requirements-ml.txt
```

Train from a local CSV:

```bash
python scripts/train_kaggle_risk.py \
  --csv path/to/cardio.csv \
  --target cardio \
  --dataset-name cardio_kaggle \
  --group-col patient_id \
  --subgroup-col gender
```

Or download directly via the Kaggle CLI (requires `~/.kaggle/kaggle.json`):

```bash
python scripts/train_kaggle_risk.py \
  --kaggle-dataset sulianova/cardiovascular-disease-dataset \
  --target cardio \
  --dataset-name cardio_kaggle
```
