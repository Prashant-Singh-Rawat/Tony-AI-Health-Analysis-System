"""
Optional Tabular Risk Inference
===============================
Loads a trained Kaggle risk artifact if present and computes a calibrated
decision-support signal strictly from extracted canonical parameters.
Never fabricates missing features to force a prediction.
"""
import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional

from ml.canonical_schema import extract_canonical_features
from ml.train_kaggle_risk import ARTIFACTS_ROOT, DISCLAIMER, predict_logistic_platt

logger = logging.getLogger(__name__)


def _resolve_latest_artifact(artifacts_root: Path = ARTIFACTS_ROOT) -> Optional[Path]:
    latest_ptr = artifacts_root / "latest.json"
    if latest_ptr.exists():
        try:
            data = json.loads(latest_ptr.read_text(encoding="utf-8"))
            candidate = Path(data.get("model_json", ""))
            if candidate.exists():
                return candidate
            rel = artifacts_root / data.get("latest_dir", "") / "model.json"
            if rel.exists():
                return rel
        except Exception as exc:
            logger.warning(f"[TabularRisk] Failed reading latest.json: {exc}")

    # Fallback: newest directory with model.json
    if artifacts_root.exists():
        candidates = sorted(artifacts_root.glob("*/model.json"), reverse=True)
        if candidates:
            return candidates[0]
    return None


def predict_optional_tabular_risk(
    extracted_parameters: Optional[List[dict]],
    patient_age: Optional[Any] = None,
    artifact_path: Optional[Path] = None,
) -> Optional[Dict[str, Any]]:
    """
    Evaluate an optional calibrated tabular model on extracted parameters.
    Returns None when no trained artifact is installed, or a structured status dict.
    """
    model_file = artifact_path or _resolve_latest_artifact()
    if not model_file or not model_file.exists():
        return None

    try:
        payload = json.loads(model_file.read_text(encoding="utf-8"))
        preprocessor = payload["preprocessor"]
        model_dict = payload["model"]
        req_features: List[str] = preprocessor["feature_names"]
        min_present = int(payload.get("min_present_features", 3))
    except Exception as exc:
        logger.warning(f"[TabularRisk] Invalid model artifact '{model_file}': {exc}")
        return None

    canon_features, _ = extract_canonical_features(extracted_parameters, patient_age=patient_age)
    present_features = [f for f in req_features if canon_features.get(f) is not None]
    missing_features = [f for f in req_features if canon_features.get(f) is None]

    if len(present_features) < min_present:
        return {
            "available": False,
            "model_version": payload.get("version"),
            "dataset_name": payload.get("dataset_name"),
            "features_present": present_features,
            "features_missing": missing_features,
            "reason": (
                f"Tabular signal skipped: only {len(present_features)} of {min_present} "
                "required canonical parameters were present in this report."
            ),
            "disclaimer": DISCLAIMER,
        }

    # Build vector using missingness indicators + train median fill (no fabricated observations)
    medians = preprocessor["medians"]
    means = preprocessor["means"]
    stds = preprocessor["stds"]
    numeric_vec = []
    missing_vec = []
    for feat in req_features:
        val = canon_features.get(feat)
        if val is None:
            missing_vec.append(1.0)
            filled = medians[feat]
        else:
            missing_vec.append(0.0)
            filled = float(val)
        numeric_vec.append((filled - means[feat]) / stds[feat])

    prob = predict_logistic_platt(model_dict, [numeric_vec + missing_vec])[0]
    return {
        "available": True,
        "model_version": payload.get("version"),
        "dataset_name": payload.get("dataset_name"),
        "model_type": model_dict.get("model_type"),
        "calibrated_probability": round(float(prob), 4),
        "risk_score_signal": round(float(prob) * 100.0, 1),
        "features_present": present_features,
        "features_missing": missing_features,
        "coverage_ratio": round(len(present_features) / max(len(req_features), 1), 3),
        "disclaimer": DISCLAIMER,
    }
