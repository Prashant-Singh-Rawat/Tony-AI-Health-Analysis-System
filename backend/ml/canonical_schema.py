"""
Canonical Clinical Feature Schema
=================================
Maps arbitrary extracted report parameters and Kaggle tabular column names
onto standardized numeric features WITHOUT fabricating missing measurements.
"""
import re
from typing import Any, Dict, List, Optional, Tuple

CANONICAL_ALIASES: Dict[str, List[str]] = {
    "age": ["age", "age_years", "patient_age"],
    "systolic_bp": ["systolic bp", "systolic blood pressure", "sbp", "ap_hi", "sysbp"],
    "diastolic_bp": ["diastolic bp", "diastolic blood pressure", "dbp", "ap_lo", "diabp", "bloodpressure"],
    "heart_rate": ["heart rate", "pulse", "pulse rate", "hr", "bpm"],
    "bmi": ["bmi", "body mass index"],
    "glucose": [
        "glucose", "fasting glucose", "fasting blood glucose", "fbs",
        "blood sugar", "random blood sugar", "rbs", "blood_glucose_level",
    ],
    "hba1c": ["hba1c", "hemoglobin a1c", "glycated hemoglobin", "a1c", "hba1c_level"],
    "cholesterol_total": ["total cholesterol", "cholesterol", "cholesterol_total", "chol"],
    "ldl": ["ldl", "ldl cholesterol", "ldl-c", "low density lipoprotein"],
    "hdl": ["hdl", "hdl cholesterol", "hdl-c", "high density lipoprotein"],
    "triglycerides": ["triglycerides", "tg", "trigs"],
    "hemoglobin": ["hemoglobin", "hb", "hgb", "haemoglobin"],
    "wbc": ["wbc", "white blood cell", "white blood cells", "tlc", "total leukocyte count"],
    "platelets": ["platelets", "platelet count", "plt"],
    "creatinine": ["creatinine", "serum creatinine", "s. creatinine"],
    "bun": ["bun", "blood urea nitrogen", "urea"],
    "alt": ["alt", "sgpt", "alt / sgpt", "alanine aminotransferase", "alamine_aminotransferase"],
    "ast": ["ast", "sgot", "ast / sgot", "aspartate aminotransferase", "aspartate_aminotransferase"],
    "tsh": ["tsh", "thyroid stimulating hormone"],
    "ferritin": ["ferritin", "serum ferritin"],
    "vitamin_d": ["vitamin d", "25-oh vitamin d", "25-hydroxy vitamin d", "vit d"],
}

_LOOKUP: Dict[str, str] = {}
for _canon, _aliases in CANONICAL_ALIASES.items():
    _LOOKUP[_canon] = _canon
    for _alias in _aliases:
        _LOOKUP[re.sub(r'[^a-z0-9]+', ' ', _alias.lower()).strip()] = _canon


def normalize_feature_name(raw_name: Optional[str]) -> Optional[str]:
    """Resolve a parameter name or dataset column header to a canonical key if known."""
    if not raw_name:
        return None
    cleaned = re.sub(r'[^a-z0-9]+', ' ', str(raw_name).lower()).strip()
    if cleaned in _LOOKUP:
        return _LOOKUP[cleaned]
    for alias, canon in _LOOKUP.items():
        if len(alias) >= 4 and (alias == cleaned or f" {alias} " in f" {cleaned} "):
            return canon
    return None


def _parse_float(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "")
    m = re.search(r'[-+]?\d+(?:\.\d+)?', text)
    if not m:
        return None
    try:
        return float(m.group(0))
    except ValueError:
        return None


def extract_canonical_features(
    parameters: Optional[List[dict]],
    patient_age: Optional[Any] = None,
) -> Tuple[Dict[str, Optional[float]], int]:
    """
    Build a canonical feature dict from extracted parameters.
    Missing values remain None (never fabricated).
    Returns (features_dict, present_count).
    """
    features: Dict[str, Optional[float]] = {k: None for k in CANONICAL_ALIASES}

    if patient_age is not None:
        age_num = _parse_float(patient_age)
        if age_num is not None and 0 < age_num <= 120:
            features["age"] = age_num

    for param in parameters or []:
        if not isinstance(param, dict):
            continue
        canon = normalize_feature_name(param.get("canonical_name") or param.get("name"))
        if not canon or canon not in features:
            continue
        num = _parse_float(param.get("value"))
        if num is not None and features[canon] is None:
            features[canon] = num

    present_count = sum(1 for v in features.values() if v is not None)
    return features, present_count
