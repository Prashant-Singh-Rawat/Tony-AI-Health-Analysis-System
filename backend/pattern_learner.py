"""
Adaptive Cross-Report Pattern Learning Engine
=============================================
Learns parameter schemas and longitudinal clinical patterns across reports even
when every uploaded PDF contains a completely different set of parameters
(e.g., Lipid Panel in visit 1, HbA1c in visit 2, CBC/Thyroid/Kidney in visit 3).
"""
from datetime import datetime
import re
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from clinical_validator import parse_numeric_value
from ml.canonical_schema import CANONICAL_ALIASES
import models

DOMAIN_KEYWORDS: List[Tuple[str, Tuple[str, ...]]] = [
    ("cardiac_acute", ("troponin", "bnp", "nt-probnp", "ck-mb", "ckmb", "d-dimer", "ecg", "ejection fraction")),
    ("cardiovascular_lipids", ("cholesterol", "ldl", "hdl", "triglyceride", "vldl", "apob", "lipoprotein", "blood pressure", "systolic", "diastolic")),
    ("glycemic_metabolic", ("glucose", "hba1c", "a1c", "glycosylated", "insulin", "homa", "fructosamine", "c-peptide")),
    ("renal", ("creatinine", "bun", "urea", "egfr", "uric acid", "albumin", "cystatin", "microalbumin")),
    ("hepatic", ("alt", "sgpt", "ast", "sgot", "bilirubin", "alkaline phosphatase", "alp", "ggt", "albumin")),
    ("thyroid", ("tsh", "t3", "t4", "ft3", "ft4", "thyroid", "anti-tpo")),
    ("hematology", ("hemoglobin", "hb", "wbc", "rbc", "platelet", "hematocrit", "mcv", "mch", "mchc", "esr")),
    ("micronutrients_iron", ("ferritin", "iron", "tibc", "transferrin", "vitamin d", "25-oh", "vitamin b12", "folate")),
    ("inflammatory", ("crp", "hs-crp", "esr", "procalcitonin", "ferritin", "il-6")),
    ("electrolytes", ("sodium", "potassium", "chloride", "bicarbonate", "calcium", "magnesium", "phosphorus")),
]


def normalize_parameter_key(name: Optional[str], canonical_name: Optional[str] = None) -> str:
    """Normalize arbitrary parameter labels into a stable key across varying reports."""
    candidates = [str(canonical_name or "").strip(), str(name or "").strip()]
    for cand in candidates:
        lower = cand.lower()
        if not lower:
            continue
        for canon_key, aliases in CANONICAL_ALIASES.items():
            if lower == canon_key or any(alias in lower for alias in aliases):
                return canon_key
    raw = (canonical_name or name or "unknown").strip().lower()
    raw = re.sub(r'[^a-z0-9]+', '_', raw).strip('_')
    return raw or "unknown"


def classify_parameter_domain(name: Optional[str], canonical_name: Optional[str] = None) -> str:
    """Assign a clinical domain dynamically to any parameter name."""
    combined = f"{name or ''} {canonical_name or ''}".lower()
    for domain, keywords in DOMAIN_KEYWORDS:
        if any(kw in combined for kw in keywords):
            return domain
    return "general_other"


def build_learned_schema_context(
    db: Session,
    user_id: int,
    clinical_intake: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Retrieve adaptive context for a patient from prior analyses + DB learned parameter stats
    so AI analysis adapts seamlessly to differing report structures.
    """
    prior_reports = (
        db.query(models.Report)
        .filter(models.Report.user_id == user_id)
        .filter(models.Report.is_deleted == False)
        .order_by(models.Report.timestamp.asc())
        .all()
    )

    known_latest_params: Dict[str, Dict[str, Any]] = {}
    prior_domains: set[str] = set()
    prior_problems: List[str] = []

    for rep in prior_reports:
        if rep.disease_type:
            prior_problems.append(rep.disease_type)
        for p in (rep.extracted_parameters or []):
            if not isinstance(p, dict) or not p.get("name"):
                continue
            pkey = normalize_parameter_key(p.get("name"), p.get("canonical_name"))
            domain = classify_parameter_domain(p.get("name"), p.get("canonical_name"))
            prior_domains.add(domain)
            known_latest_params[pkey] = {
                "name": p.get("canonical_name") or p.get("name"),
                "value": p.get("value"),
                "unit": p.get("unit"),
                "status": p.get("computed_status") or p.get("status") or "unknown",
                "domain": domain,
                "report_date": rep.timestamp.isoformat() if rep.timestamp else None,
            }

    top_stats = (
        db.query(models.LearnedParameterStat)
        .order_by(models.LearnedParameterStat.seen_count.desc())
        .limit(20)
        .all()
    )

    return {
        "prior_report_count": len(prior_reports),
        "prior_problems": list(dict.fromkeys(prior_problems)),
        "prior_domains": sorted(prior_domains),
        "latest_known_parameters": list(known_latest_params.values())[:25],
        "system_learned_schemas": [
            {
                "canonical_key": s.canonical_key,
                "domain": s.domain,
                "display_names": (s.display_names or [])[:4],
                "seen_count": s.seen_count,
            }
            for s in top_stats
        ],
        "clinical_intake": clinical_intake or {},
    }


def learn_cross_report_patterns(
    historical_reports: List[models.Report],
    current_params: List[Dict[str, Any]],
    current_risk_score: float,
    clinical_intake: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Compare current parameters against prior reports (even with completely different tests),
    compute shared trajectories, detect cross-panel clinical patterns, and note adaptive details.
    """
    current_by_key: Dict[str, Dict[str, Any]] = {}
    current_domains: Dict[str, List[Dict[str, Any]]] = {}

    for p in current_params or []:
        if not isinstance(p, dict) or not p.get("name"):
            continue
        pkey = normalize_parameter_key(p.get("name"), p.get("canonical_name"))
        domain = classify_parameter_domain(p.get("name"), p.get("canonical_name"))
        enriched = {**p, "canonical_key": pkey, "domain": domain}
        current_by_key[pkey] = enriched
        current_domains.setdefault(domain, []).append(enriched)

    # Index historical observations across all prior reports
    history_by_key: Dict[str, List[Dict[str, Any]]] = {}
    history_domains_abnormal: Dict[str, List[str]] = {}
    prior_risks: List[float] = []

    for rep in historical_reports:
        if rep.risk_score is not None:
            prior_risks.append(float(rep.risk_score))
        for p in (rep.extracted_parameters or []):
            if not isinstance(p, dict) or not p.get("name"):
                continue
            pkey = normalize_parameter_key(p.get("name"), p.get("canonical_name"))
            domain = classify_parameter_domain(p.get("name"), p.get("canonical_name"))
            status = str(p.get("computed_status") or p.get("status") or "unknown").lower()
            entry = {
                "report_id": rep.id,
                "timestamp": rep.timestamp.isoformat() if rep.timestamp else None,
                "name": p.get("canonical_name") or p.get("name"),
                "value": p.get("value"),
                "unit": p.get("unit"),
                "status": status,
                "domain": domain,
            }
            history_by_key.setdefault(pkey, []).append(entry)
            if status in ("high", "low", "abnormal", "out_of_range", "borderline"):
                history_domains_abnormal.setdefault(domain, []).append(
                    f"{entry['name']} ({entry['value']}{' ' + entry['unit'] if entry['unit'] else ''})"
                )

    current_domains_abnormal: Dict[str, List[str]] = {}
    for domain, items in current_domains.items():
        for p in items:
            status = str(p.get("computed_status") or p.get("status") or "unknown").lower()
            if status in ("high", "low", "abnormal", "out_of_range", "borderline"):
                current_domains_abnormal.setdefault(domain, []).append(
                    f"{p.get('canonical_name') or p.get('name')} ({p.get('value')}{' ' + p['unit'] if p.get('unit') else ''})"
                )

    # 1. Shared Parameter Trajectories (parameters overlapping between current and past reports)
    trajectories: List[Dict[str, Any]] = []
    for pkey, cur in current_by_key.items():
        past_list = history_by_key.get(pkey)
        if not past_list:
            continue
        prev = past_list[-1]
        cur_num, _ = parse_numeric_value(cur.get("value"))
        prev_num, _ = parse_numeric_value(prev.get("value"))
        delta = None
        pct_change = None
        direction = "changed"
        if cur_num is not None and prev_num is not None:
            delta = round(cur_num - prev_num, 3)
            if prev_num != 0:
                pct_change = round(((cur_num - prev_num) / abs(prev_num)) * 100.0, 1)
            if abs(delta) < 1e-6:
                direction = "stable"
            elif cur.get("status") == "normal" and prev.get("status") != "normal":
                direction = "improving"
            elif cur.get("status") != "normal" and prev.get("status") == "normal":
                direction = "worsening"
            else:
                direction = "increased" if delta > 0 else "decreased"

        trajectories.append({
            "parameter": cur.get("canonical_name") or cur.get("name"),
            "canonical_key": pkey,
            "domain": cur.get("domain"),
            "previous_value": prev.get("value"),
            "current_value": cur.get("value"),
            "unit": cur.get("unit") or prev.get("unit"),
            "delta": delta,
            "pct_change": pct_change,
            "direction": direction,
        })

    # 2. Cross-Panel Multi-Domain Patterns (even when reports measure DIFFERENT biomarkers)
    combined_abnormal_domains = set(history_domains_abnormal.keys()) | set(current_domains_abnormal.keys())
    reported_conditions = {
        str(c).strip().lower()
        for c in ((clinical_intake or {}).get("serious_conditions") or [])
        if str(c).strip()
    }
    patterns_detected: List[Dict[str, Any]] = []

    if (
        ("cardiovascular_lipids" in combined_abnormal_domains and "glycemic_metabolic" in combined_abnormal_domains)
        or ("diabetes" in reported_conditions and "cardiovascular_lipids" in combined_abnormal_domains)
        or ("heart_attack" in reported_conditions and "glycemic_metabolic" in combined_abnormal_domains)
    ):
        patterns_detected.append({
            "pattern": "Cardiometabolic Cluster",
            "severity": "high",
            "evidence": (
                history_domains_abnormal.get("cardiovascular_lipids", [])[:2]
                + current_domains_abnormal.get("cardiovascular_lipids", [])[:2]
                + history_domains_abnormal.get("glycemic_metabolic", [])[:2]
                + current_domains_abnormal.get("glycemic_metabolic", [])[:2]
            ),
            "summary": "Cross-report lipid and glycemic abnormalities/history point to compounded cardiometabolic risk.",
        })

    if "hematology" in combined_abnormal_domains and "micronutrients_iron" in combined_abnormal_domains:
        patterns_detected.append({
            "pattern": "Hematologic & Micronutrient Axis",
            "severity": "moderate",
            "evidence": (
                current_domains_abnormal.get("hematology", [])[:2]
                + current_domains_abnormal.get("micronutrients_iron", [])[:2]
                + history_domains_abnormal.get("hematology", [])[:2]
                + history_domains_abnormal.get("micronutrients_iron", [])[:2]
            ),
            "summary": "Combined blood-count and iron/vitamin changes observed across uploaded panels.",
        })

    if (
        "renal" in combined_abnormal_domains
        and (
            "diabetes" in reported_conditions
            or "hypertension" in reported_conditions
            or "kidney_disease" in reported_conditions
            or "electrolytes" in combined_abnormal_domains
        )
    ):
        patterns_detected.append({
            "pattern": "Cardiorenal / Metabolic Strain",
            "severity": "high",
            "evidence": (
                current_domains_abnormal.get("renal", [])[:2]
                + history_domains_abnormal.get("renal", [])[:2]
                + current_domains_abnormal.get("electrolytes", [])[:2]
            ),
            "summary": "Renal or electrolyte findings alongside vascular/glycemic history warrant kidney-protective review.",
        })

    if "thyroid" in combined_abnormal_domains and "cardiovascular_lipids" in combined_abnormal_domains:
        patterns_detected.append({
            "pattern": "Thyroid-Lipid Endocrine Coupling",
            "severity": "moderate",
            "evidence": (
                current_domains_abnormal.get("thyroid", [])[:2]
                + current_domains_abnormal.get("cardiovascular_lipids", [])[:2]
            ),
            "summary": "Thyroid dysfunction across visits can contribute directly to lipid profile shifts.",
        })

    if "cardiac_acute" in combined_abnormal_domains or "heart_attack" in reported_conditions:
        patterns_detected.append({
            "pattern": "Acute / Prior Cardiac Monitoring",
            "severity": "high",
            "evidence": current_domains_abnormal.get("cardiac_acute", [])[:3] or ["Reported prior cardiac event/condition"],
            "summary": "Active cardiac markers or reported heart attack history require cardiologist-supervised care.",
        })

    # 3. Novel parameters appearing in current report that were not in prior history
    novel_parameters = [
        cur.get("canonical_name") or cur.get("name")
        for pkey, cur in current_by_key.items()
        if pkey not in history_by_key
    ]

    # 4. Adaptive next-parameter focus tailored strictly to active domains/conditions
    adaptive_details_requested: List[str] = []
    if "diabetes" in reported_conditions and "glycemic_metabolic" not in current_domains:
        adaptive_details_requested.append("HbA1c / fasting glucose follow-up (reported Diabetes; not included in this PDF)")
    if ("heart_attack" in reported_conditions or "hypertension" in reported_conditions) and "cardiovascular_lipids" not in current_domains:
        adaptive_details_requested.append("Lipid profile & blood pressure log (reported cardiac/BP history; absent from this PDF)")
    if "kidney_disease" in reported_conditions and "renal" not in current_domains:
        adaptive_details_requested.append("Serum creatinine / eGFR (reported kidney history; absent from this PDF)")

    previous_risk = prior_risks[-1] if prior_risks else None
    risk_delta = round(float(current_risk_score) - previous_risk, 1) if previous_risk is not None else None

    return {
        "schema_adapted": True,
        "historical_reports_compared": len(historical_reports),
        "current_domains": sorted(current_domains.keys()),
        "all_domains_seen": sorted(combined_abnormal_domains | set(current_domains.keys())),
        "overlapping_parameter_trajectories": trajectories,
        "novel_parameters_in_this_report": novel_parameters,
        "cross_panel_patterns": patterns_detected,
        "adaptive_details_to_fetch_next": adaptive_details_requested,
        "previous_risk_score": previous_risk,
        "risk_delta": risk_delta,
    }


def persist_learned_knowledge_and_patient_record(
    db: Session,
    user: models.User,
    saved_report: models.Report,
    clinical_intake: Optional[Dict[str, Any]],
    learned_patterns: Optional[Dict[str, Any]],
) -> None:
    """
    Update learned parameter schema catalog and per-person current/previous PatientRecord in DB.
    """
    now = datetime.utcnow()
    intake_conditions = [
        str(c).strip()
        for c in ((clinical_intake or {}).get("serious_conditions") or [])
        if str(c).strip() and str(c).strip().lower() != "none"
    ]

    # 1. Update adaptive LearnedParameterStat for every parameter seen in this report
    for p in (saved_report.extracted_parameters or []):
        if not isinstance(p, dict) or not p.get("name"):
            continue
        pkey = normalize_parameter_key(p.get("name"), p.get("canonical_name"))
        domain = classify_parameter_domain(p.get("name"), p.get("canonical_name"))
        status = str(p.get("computed_status") or p.get("status") or "unknown").lower()
        is_abn = status in ("high", "low", "abnormal", "out_of_range", "borderline")

        stat = db.query(models.LearnedParameterStat).filter(
            models.LearnedParameterStat.canonical_key == pkey
        ).first()
        if not stat:
            stat = models.LearnedParameterStat(
                canonical_key=pkey,
                domain=domain,
                display_names=[p.get("name")],
                units_seen=[p.get("unit")] if p.get("unit") else [],
                seen_count=1,
                abnormal_count=1 if is_abn else 0,
                associated_conditions=([saved_report.disease_type] if saved_report.disease_type else []) + intake_conditions,
                last_seen_at=now,
            )
            db.add(stat)
        else:
            names = list(stat.display_names or [])
            if p.get("name") and p.get("name") not in names:
                names.append(p.get("name"))
            units = list(stat.units_seen or [])
            if p.get("unit") and p.get("unit") not in units:
                units.append(p.get("unit"))
            conds = list(stat.associated_conditions or [])
            for cond in ([saved_report.disease_type] if saved_report.disease_type else []) + intake_conditions:
                if cond and cond not in conds:
                    conds.append(cond)
            stat.display_names = names[-15:]
            stat.units_seen = units[-10:]
            stat.associated_conditions = conds[-20:]
            stat.seen_count = (stat.seen_count or 0) + 1
            stat.abnormal_count = (stat.abnormal_count or 0) + (1 if is_abn else 0)
            stat.last_seen_at = now

    # 2. Update per-person longitudinal PatientRecord (current + previous analysis summary)
    all_user_reports = (
        db.query(models.Report)
        .filter(models.Report.user_id == user.id)
        .filter(models.Report.is_deleted == False)
        .order_by(models.Report.timestamp.asc(), models.Report.id.asc())
        .all()
    )
    if not all_user_reports:
        db.commit()
        return

    latest = all_user_reports[-1]
    previous = all_user_reports[-2] if len(all_user_reports) >= 2 else None

    merged_conditions: List[str] = []
    problems_history: List[str] = []
    domains_seen: set[str] = set((learned_patterns or {}).get("all_domains_seen") or [])

    for rep in all_user_reports:
        if rep.disease_type and rep.disease_type not in problems_history:
            problems_history.append(rep.disease_type)
        rep_intake = rep.clinical_intake or {}
        for cond in (rep_intake.get("serious_conditions") or []):
            cond_s = str(cond).strip()
            if cond_s and cond_s.lower() != "none" and cond_s not in merged_conditions:
                merged_conditions.append(cond_s)
        for p in (rep.extracted_parameters or []):
            if isinstance(p, dict) and p.get("name"):
                domains_seen.add(classify_parameter_domain(p.get("name"), p.get("canonical_name")))

    risk_delta = None
    if previous is not None and latest.risk_score is not None and previous.risk_score is not None:
        risk_delta = round(float(latest.risk_score) - float(previous.risk_score), 1)

    record = db.query(models.PatientRecord).filter(models.PatientRecord.user_id == user.id).first()
    if not record:
        record = models.PatientRecord(user_id=user.id)
        db.add(record)

    record.patient_name = latest.patient_name or user.name
    record.email = user.email
    record.serious_conditions = merged_conditions
    record.total_analyses = len(all_user_reports)
    record.first_analysis_at = all_user_reports[0].timestamp
    record.latest_analysis_at = latest.timestamp
    record.latest_report_id = latest.id
    record.previous_report_id = previous.id if previous else None
    record.latest_disease_type = latest.disease_type
    record.latest_risk_score = latest.risk_score
    record.previous_risk_score = previous.risk_score if previous else None
    record.risk_delta = risk_delta
    record.problems_history = problems_history
    record.learned_domains = sorted(domains_seen)
    record.updated_at = now

    db.commit()
