"""
Deterministic Clinical & Numeric Verification Layer
===================================================
Runs after AI extraction and before final persistence/summary return to:
  1. Parse numeric values and printed reference ranges safely.
  2. Compute deterministic parameter status (`low`, `normal`, `high`, `out_of_range`, `unknown`).
  3. Flag discrepancies between printed report flags and numeric comparisons.
  4. Surface `missing_or_unclear_items` explicitly without fabricating values.
  5. Ground risk scores, partial-confidence notices, and optional tabular model signals.
"""
import logging
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

_QUALITATIVE_NORMAL = {"negative", "non-reactive", "non reactive", "absent", "nil", "none", "normal"}
_QUALITATIVE_ABNORMAL = {"positive", "reactive", "present", "trace", "detected", "abnormal", "1+", "2+", "3+", "4+"}


def parse_numeric_value(raw_value: Any) -> Tuple[Optional[float], Optional[str]]:
    """
    Safely parse a numeric measurement and optional inequality prefix (`<`, `<=`, `>`, `>=`).
    Returns (float_val, comparator) or (None, None) if non-numeric.
    """
    if raw_value is None or isinstance(raw_value, bool):
        return None, None
    if isinstance(raw_value, (int, float)):
        return float(raw_value), None

    text = str(raw_value).strip().replace(",", "")
    if not text:
        return None, None

    m = re.match(r'^(<=|>=|<|>)?\s*([-+]?\d+(?:\.\d+)?)\b', text)
    if not m:
        return None, None

    comparator = m.group(1)
    try:
        return float(m.group(2)), comparator
    except ValueError:
        return None, None


def parse_reference_range(ref_str: Optional[str]) -> Optional[Dict[str, Any]]:
    """
    Parse printed reference ranges such as:
      - "12.0 - 16.0" / "12–16 g/dL" / "12.0 to 16.0"
      - "< 200" / "<= 5.7" / "Up to 150" / "Below 100"
      - "> 40" / ">= 60" / "Above 40"
      - "Negative" / "Non-reactive"
    Returns a structured range spec dict or None if unparseable.
    """
    if not ref_str:
        return None
    text = str(ref_str).strip().replace(",", "")
    if not text or text.lower() in ("not found", "n/a", "na", "null", "none", "-", "—"):
        return None

    lower_text = text.lower()

    # 1. Closed interval: "12.0 - 16.0", "12–16", "12 to 16"
    interval_match = re.search(
        r'([-+]?\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*([-+]?\d+(?:\.\d+)?)',
        lower_text,
    )
    if interval_match:
        low = float(interval_match.group(1))
        high = float(interval_match.group(2))
        if low <= high:
            return {"kind": "interval", "low": low, "high": high}

    # 2. Upper-bound only: "< 200", "<= 5.7", "up to 150", "below 100", "desirable < 200"
    upper_match = re.search(
        r'(?:(<=|<)|(?:up\s*to|below|less\s*than))\s*([-+]?\d+(?:\.\d+)?)',
        lower_text,
    )
    if upper_match:
        op = upper_match.group(1) or "<="
        return {"kind": "upper", "inclusive": (op == "<="), "high": float(upper_match.group(2))}

    # 3. Lower-bound only: "> 40", ">= 60", "above 40", "more than 40"
    lower_match = re.search(
        r'(?:(>=|>)|(?:above|more\s*than|greater\s*than))\s*([-+]?\d+(?:\.\d+)?)',
        lower_text,
    )
    if lower_match:
        op = lower_match.group(1) or ">="
        return {"kind": "lower", "inclusive": (op == ">="), "low": float(lower_match.group(2))}

    # 4. Qualitative expected negative/normal
    if any(tok in lower_text for tok in ("negative", "non-reactive", "non reactive", "absent", "nil")):
        return {"kind": "qualitative_negative"}

    return None


def _normalize_flag(flag_str: Optional[str]) -> Optional[str]:
    if not flag_str:
        return None
    s = str(flag_str).strip().lower()
    if s in ("null", "none", "n/a", "not found", ""):
        return None
    if s in ("h", "high", "elevated", "above", "critical high"):
        return "high"
    if s in ("l", "low", "decreased", "below", "critical low"):
        return "low"
    if s in ("borderline", "b", "slightly high", "slightly low"):
        return "borderline"
    if s in ("n", "normal", "within range", "negative", "non-reactive", "non reactive"):
        return "normal"
    if s in ("abnormal", "a", "positive", "reactive", "out_of_range", "out of range"):
        return "abnormal"
    return s


def evaluate_parameter(param: Dict[str, Any]) -> Dict[str, Any]:
    """
    Deterministically evaluate a single extracted parameter against its printed
    reference range and check for discrepancies against printed flags.
    """
    name = str(param.get("name") or "Unknown Parameter").strip()
    canonical_name = str(param.get("canonical_name") or name).strip()
    raw_value = param.get("value")
    unit = param.get("unit")
    if unit in ("", "Not Found", "N/A", "null", "None"):
        unit = None

    ref_range = param.get("reference_range") or param.get("reference_interval")
    if ref_range in ("", "Not Found", "N/A", "null", "None"):
        ref_range = None

    reported_flag = param.get("reported_flag")
    if reported_flag in ("", "Not Found", "N/A", "null", "None"):
        reported_flag = None

    try:
        confidence = float(param.get("confidence") if param.get("confidence") is not None else 0.85)
    except (TypeError, ValueError):
        confidence = 0.75
    confidence = max(0.0, min(1.0, round(confidence, 2)))

    evidence_snippet = param.get("evidence_snippet")
    if evidence_snippet in ("", "null", "None"):
        evidence_snippet = None

    num_val, val_comp = parse_numeric_value(raw_value)
    parsed_ref = parse_reference_range(ref_range)

    computed_status = "unknown"
    if parsed_ref is not None:
        kind = parsed_ref["kind"]
        if kind == "interval" and num_val is not None:
            if num_val < parsed_ref["low"]:
                computed_status = "low"
            elif num_val > parsed_ref["high"]:
                computed_status = "high"
            else:
                computed_status = "normal"
        elif kind == "upper" and num_val is not None:
            within = (num_val <= parsed_ref["high"]) if parsed_ref["inclusive"] else (num_val < parsed_ref["high"])
            if val_comp in ("<", "<=") and num_val <= parsed_ref["high"]:
                within = True
            computed_status = "normal" if within else "high"
        elif kind == "lower" and num_val is not None:
            within = (num_val >= parsed_ref["low"]) if parsed_ref["inclusive"] else (num_val > parsed_ref["low"])
            if val_comp in (">", ">=") and num_val >= parsed_ref["low"]:
                within = True
            computed_status = "normal" if within else "low"
        elif kind == "qualitative_negative" and raw_value is not None:
            val_lower = str(raw_value).strip().lower()
            if any(tok in val_lower for tok in _QUALITATIVE_NORMAL):
                computed_status = "normal"
            elif any(tok in val_lower for tok in _QUALITATIVE_ABNORMAL):
                computed_status = "out_of_range"
    elif raw_value is not None and num_val is None:
        val_lower = str(raw_value).strip().lower()
        if val_lower in _QUALITATIVE_NORMAL:
            computed_status = "normal"
        elif val_lower in _QUALITATIVE_ABNORMAL:
            computed_status = "out_of_range"

    norm_reported = _normalize_flag(reported_flag)
    norm_ai_status = _normalize_flag(param.get("status"))

    # Discrepancy detection: printed flag vs deterministic numeric range check
    flag_discrepancy: Optional[str] = None
    if computed_status != "unknown" and norm_reported is not None:
        if computed_status == "normal" and norm_reported in ("high", "low", "abnormal"):
            flag_discrepancy = (
                f"Printed flag '{reported_flag}' differs from numeric check "
                f"({raw_value} within printed range '{ref_range}')."
            )
        elif computed_status in ("high", "low", "abnormal") and norm_reported == "normal":
            flag_discrepancy = (
                f"Printed flag '{reported_flag}' says normal, but {raw_value} is "
                f"{computed_status.upper()} relative to printed range '{ref_range}'."
            )
        elif computed_status in ("high", "low") and norm_reported in ("high", "low") and computed_status != norm_reported:
            flag_discrepancy = (
                f"Printed flag '{reported_flag}' conflicts with directional comparison ({computed_status.upper()})."
            )

    # Effective status prioritizes deterministic comparison when known
    if computed_status != "unknown":
        effective_status = computed_status
    elif norm_reported is not None:
        effective_status = norm_reported
    elif norm_ai_status is not None:
        effective_status = norm_ai_status
    else:
        effective_status = "unknown"

    return {
        "name": name,
        "canonical_name": canonical_name,
        "value": raw_value,
        "unit": unit,
        "reference_range": ref_range,
        "reference_interval": ref_range or "",
        "reported_flag": reported_flag,
        "computed_status": computed_status,
        "status": effective_status,
        "flag_discrepancy": flag_discrepancy,
        "confidence": confidence,
        "evidence_snippet": evidence_snippet,
    }


def evaluate_clinical_triage(
    clinical_intake: Optional[Dict[str, Any]],
    ai_result: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """
    Apply deterministic safety guardrails based on patient-reported serious conditions
    (e.g., Diabetes, prior Heart Attack) and acute red-flag symptoms BEFORE tips/plans are returned.
    """
    if not clinical_intake or not isinstance(clinical_intake, dict):
        return None

    conditions = [
        str(c).strip().lower()
        for c in (clinical_intake.get("serious_conditions") or [])
        if str(c).strip() and str(c).strip().lower() not in ("none", "none_of_the_above")
    ]
    red_flags = [
        str(s).strip().lower()
        for s in (clinical_intake.get("red_flag_symptoms") or [])
        if str(s).strip() and str(s).strip().lower() not in ("none", "none_of_these")
    ]

    if not conditions and not red_flags:
        return None

    has_acute_red_flag = len(red_flags) > 0
    has_cardiac_history = any(k in c for c in conditions for k in ("heart_attack", "coronary", "cardiac", "stroke"))
    has_diabetes = any("diabetes" in c for c in conditions)
    has_kidney = any("kidney" in c or "ckd" in c or "renal" in c for c in conditions)
    has_hypertension = any("hypertension" in c or "blood_pressure" in c for c in conditions)

    precautions: List[str] = []
    if has_cardiac_history:
        precautions.append(
            "Cardiac / prior heart attack history reported: obtain cardiologist approval before increasing exercise intensity and monitor chest discomfort or dyspnea."
        )
    if has_diabetes:
        precautions.append(
            "Diabetes reported: pair meals with balanced fiber/protein, avoid concentrated sugars, and check blood glucose before/after activity to prevent hypoglycemia."
        )
    if has_hypertension:
        precautions.append(
            "Hypertension reported: avoid breath-holding (Valsalva) heavy lifts, prioritize low-sodium meals, and track home blood pressure."
        )
    if has_kidney:
        precautions.append(
            "Kidney disease reported: verify protein, sodium, and potassium food targets with your nephrologist before altering diet."
        )
    if clinical_intake.get("medications"):
        precautions.append(
            f"Reported medications ({str(clinical_intake.get('medications'))[:120]}): review lab interactions and dosing with your physician."
        )

    if has_acute_red_flag:
        alert = {
            "level": "emergency",
            "title": "Urgent Medical Symptoms Reported — Pause Exercise Plans",
            "message": (
                "You reported acute warning symptoms (" + ", ".join(r.replace("_", " ") for r in red_flags) + "). "
                "Do not follow routine fitness plans. Seek immediate emergency medical evaluation or contact a physician now."
            ),
            "exercise_restricted": True,
            "reported_conditions": conditions,
            "red_flags": red_flags,
            "precautions": precautions,
        }
        ai_result["exercise_plan"] = {
            "schedule": [
                {
                    "day": "Today",
                    "activity": "Rest & Urgent Medical Evaluation (Exercise Paused)",
                    "intensity": "Paused for Safety",
                    "duration": "Until Physician Clearance",
                }
            ],
            "plan_overview": {
                "calories_burn": 0,
                "recommended_days": "Medical Clearance Required",
                "strength_days": "Paused",
                "daily_avg": "Rest",
            },
            "guidelines": [
                "Routine exercise is paused because acute red-flag symptoms were reported.",
                "Seek prompt evaluation at an emergency department or from your cardiologist/physician.",
            ],
            "benefits": ["Prioritizes patient stabilization before physical exertion"],
        }
        ai_result["risk_score"] = round(max(float(ai_result.get("risk_score") or 0.0), 80.0), 1)
        if ai_result.get("overall_status") in (None, "", "Low Risk", "Improving"):
            ai_result["overall_status"] = "High Risk"
        return alert

    return {
        "level": "precaution",
        "title": "Condition-Adapted Clinical Care Plan Active",
        "message": (
            "Analysis and lifestyle plans have been adapted for reported conditions: "
            + ", ".join(c.replace("_", " ").title() for c in conditions)
            + "."
        ),
        "exercise_restricted": False,
        "reported_conditions": conditions,
        "red_flags": [],
        "precautions": precautions,
    }


def validate_and_ground_analysis(
    ai_result: Dict[str, Any],
    extracted_text: str = "",
    is_scanned: bool = False,
    patient_age: Optional[Any] = None,
    tabular_artifact_path: Optional[Path] = None,
    clinical_intake: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Validate all extracted parameters deterministically, flag missing/unclear items,
    calibrate/ground the risk score, and optionally attach a Kaggle tabular risk signal.
    """
    raw_params = ai_result.get("extracted_parameters") or []
    validated_params: List[Dict[str, Any]] = []
    missing_or_unclear: List[str] = []
    discrepancies: List[str] = []

    for item in raw_params:
        if not isinstance(item, dict) or not item.get("name"):
            continue
        evaluated = evaluate_parameter(item)
        validated_params.append(evaluated)

        p_name = evaluated["name"]
        if evaluated["value"] is None or str(evaluated["value"]).strip() == "":
            missing_or_unclear.append(f"{p_name}: value missing or unreadable in report.")
        if evaluated["confidence"] < 0.75:
            missing_or_unclear.append(
                f"{p_name}: low extraction confidence ({int(evaluated['confidence'] * 100)}%); verify against original PDF."
            )
        if evaluated["computed_status"] == "unknown":
            missing_or_unclear.append(
                f"{p_name}: printed reference range missing or non-standard; cannot verify numerically."
            )
        if evaluated["flag_discrepancy"]:
            discrepancies.append(f"{p_name}: {evaluated['flag_discrepancy']}")

    if is_scanned:
        missing_or_unclear.append(
            "Document was processed as a scanned/image PDF; confirm decimal points and units against the original copy."
        )

    ai_result["extracted_parameters"] = validated_params

    # Deterministic risk calibration & partial-score detection
    total_count = len(validated_params)
    unknown_count = sum(1 for p in validated_params if p["computed_status"] == "unknown")
    low_conf_count = sum(1 for p in validated_params if p["confidence"] < 0.75)
    abnormal_count = sum(
        1 for p in validated_params
        if p["status"] in ("high", "low", "abnormal", "out_of_range", "borderline")
    )

    partial_risk_score = (total_count == 0) or (unknown_count > 0) or (low_conf_count > 0) or is_scanned

    try:
        raw_risk = float(ai_result.get("risk_score") or 0.0)
    except (TypeError, ValueError):
        raw_risk = 0.0

    if total_count > 0:
        if abnormal_count == 0 and unknown_count == 0:
            raw_risk = max(5.0, min(raw_risk if raw_risk > 0 else 10.0, 25.0))
        elif abnormal_count > 0:
            min_expected = min(90.0, 15.0 + abnormal_count * 12.0)
            raw_risk = max(raw_risk, min_expected)
    raw_risk = round(max(0.0, min(100.0, raw_risk)), 1)
    ai_result["risk_score"] = raw_risk

    # Optional Kaggle tabular risk ensemble signal (strictly non-fabricating)
    tabular_signal = None
    try:
        from ml.tabular_risk import predict_optional_tabular_risk
        tabular_signal = predict_optional_tabular_risk(
            validated_params,
            patient_age=patient_age or ai_result.get("patient_age"),
            artifact_path=tabular_artifact_path,
        )
    except Exception as exc:
        logger.warning(f"[Validator] Optional tabular risk check skipped: {exc}")

    # Grounding check: detect if narrative/questions cite canonical biomarkers absent from report
    grounding_warnings: List[str] = []
    try:
        from ml.canonical_schema import CANONICAL_ALIASES
        present_lower = " ".join(
            f"{p.get('name', '')} {p.get('canonical_name', '')}".lower()
            for p in validated_params
        ) + " " + (extracted_text or "").lower()
        narrative = " ".join(
            [str(ai_result.get("concerns") or "")]
            + [str(q) for q in (ai_result.get("doctor_questions") or [])]
            + [str(s) for s in (ai_result.get("next_steps") or [])]
        ).lower()
        for canon_key, aliases in CANONICAL_ALIASES.items():
            if canon_key in ("age", "bmi", "heart_rate"):
                continue
            for alias in aliases:
                if len(alias) >= 5 and re.search(rf'\b{re.escape(alias)}\b', narrative):
                    if not re.search(rf'\b{re.escape(alias)}\b', present_lower) and canon_key.replace("_", " ") not in present_lower:
                        grounding_warnings.append(
                            f"Summary mentions '{alias}' which was not found in extracted parameters."
                        )
                    break
    except Exception:
        pass

    # Ground `concerns` with explicit uncertainty/discrepancy notices when warranted
    concerns = str(ai_result.get("concerns") or "").strip()
    notices: List[str] = []
    if partial_risk_score and total_count > 0:
        notices.append(
            f"Note: Risk assessment is partial because {unknown_count} parameter(s) lack a parseable reference range or have lower scan confidence."
        )
    if discrepancies:
        notices.append("Flag discrepancies detected: " + " | ".join(discrepancies[:3]))
    if grounding_warnings:
        notices.append("Grounding notice: " + " | ".join(grounding_warnings[:2]))
    if notices:
        concerns = (concerns + "\n\n" + " ".join(notices)).strip() if concerns else " ".join(notices)
    ai_result["concerns"] = concerns

    ai_result["missing_or_unclear_items"] = missing_or_unclear
    ai_result["tabular_model_signal"] = tabular_signal
    triage_alert = evaluate_clinical_triage(clinical_intake, ai_result)
    if triage_alert:
        ai_result["triage_alert"] = triage_alert
        triage_summary = triage_alert["message"] + (
            (" " + " ".join(triage_alert["precautions"][:2])) if triage_alert.get("precautions") else ""
        )
        cur_concerns = str(ai_result.get("concerns") or "").strip()
        if triage_alert["level"] == "emergency" or (
            triage_alert.get("reported_conditions") and triage_alert["message"] not in cur_concerns
        ):
            ai_result["concerns"] = f"[{triage_alert['title']}] {triage_summary}\n\n{cur_concerns}".strip()
        dq = list(ai_result.get("doctor_questions") or [])
        if triage_alert["level"] == "precaution" and not any("reported" in str(q).lower() for q in dq):
            dq.insert(
                0,
                f"Given my reported {', '.join(c.replace('_', ' ') for c in triage_alert['reported_conditions'][:3])}, how do these new lab findings change my medication or safety targets?",
            )
            ai_result["doctor_questions"] = dq

    ai_result["validation_summary"] = {
        "total_parameters": total_count,
        "abnormal_count": abnormal_count,
        "unknown_range_count": unknown_count,
        "low_confidence_count": low_conf_count,
        "discrepancies": discrepancies,
        "grounding_warnings": grounding_warnings,
        "partial_risk_score": partial_risk_score,
        "is_scanned": is_scanned,
        "triage_level": triage_alert["level"] if triage_alert else None,
    }

    return ai_result
