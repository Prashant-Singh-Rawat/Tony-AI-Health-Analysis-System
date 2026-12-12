"""
Smoke and unit tests for the optional Kaggle tabular clinical risk training
and inference pipeline on synthetic fixture data.
"""
import csv
from pathlib import Path

from ml.tabular_risk import predict_optional_tabular_risk
from ml.train_kaggle_risk import group_aware_split, load_csv_records, train_pipeline


def _write_synthetic_cardio_csv(path: Path) -> None:
    rows = []
    # 30 synthetic patient groups with 2 visits each (60 rows total), including missingness
    for pid in range(1, 31):
        high_risk = 1 if pid % 2 == 0 else 0
        for visit in range(2):
            sbp = 152 + visit * 2 + (pid % 5) if high_risk else 112 + (pid % 4)
            glucose = 165 + (pid % 7) if high_risk else 88 + (pid % 5)
            chol = "" if (pid % 6 == 0 and visit == 1) else (248 if high_risk else 172)
            bmi = 30.5 if high_risk else 22.8
            age = 40 + (pid % 30)
            sex = "F" if pid % 3 == 0 else "M"
            rows.append({
                "patient_id": f"pt_{pid}",
                "Age": age,
                "ap_hi": sbp,
                "Glucose": glucose,
                "Cholesterol": chol,
                "BMI": bmi,
                "sex": sex,
                "cardio": high_risk,
            })

    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


def test_group_aware_split_prevents_leakage(tmp_path: Path):
    csv_path = tmp_path / "synthetic_cardio.csv"
    _write_synthetic_cardio_csv(csv_path)

    records, features = load_csv_records(
        csv_path=csv_path,
        target_col="cardio",
        group_col="patient_id",
        subgroup_col="sex",
    )
    assert "systolic_bp" in features
    assert "glucose" in features

    train_r, val_r, test_r = group_aware_split(records, seed=7)
    train_groups = {r["group"] for r in train_r}
    val_groups = {r["group"] for r in val_r}
    test_groups = {r["group"] for r in test_r}

    # Zero patient overlap across splits
    assert train_groups.isdisjoint(val_groups)
    assert train_groups.isdisjoint(test_groups)
    assert val_groups.isdisjoint(test_groups)


def test_kaggle_pipeline_train_and_optional_inference(tmp_path: Path):
    csv_path = tmp_path / "synthetic_cardio.csv"
    _write_synthetic_cardio_csv(csv_path)

    out_dir = tmp_path / "artifacts"
    result = train_pipeline(
        csv_path=csv_path,
        target_col="cardio",
        dataset_name="synthetic_cardio",
        group_col="patient_id",
        subgroup_col="sex",
        output_root=out_dir,
        min_present_features=3,
        seed=42,
    )

    model_json = Path(result["model_json"])
    assert model_json.exists()
    meta = result["metadata"]
    assert meta["test_metrics"]["roc_auc"] is not None
    assert meta["test_metrics"]["roc_auc"] >= 0.8
    assert "subgroup_slices" in meta["test_metrics"]

    # Sufficient canonical features present -> produces calibrated signal
    high_risk_params = [
        {"name": "Systolic BP", "canonical_name": "systolic_bp", "value": 158},
        {"name": "Fasting Glucose", "canonical_name": "glucose", "value": 174},
        {"name": "BMI", "canonical_name": "bmi", "value": 31.2},
    ]
    signal = predict_optional_tabular_risk(
        high_risk_params,
        patient_age="58 Years",
        artifact_path=model_json,
    )
    assert signal is not None
    assert signal["available"] is True
    assert signal["risk_score_signal"] > 50.0
    assert "cholesterol_total" in signal["features_missing"]

    # Too few canonical features -> skips cleanly without fabricating missing features
    sparse_params = [{"name": "TSH", "canonical_name": "tsh", "value": 2.4}]
    skipped = predict_optional_tabular_risk(sparse_params, artifact_path=model_json)
    assert skipped is not None
    assert skipped["available"] is False
