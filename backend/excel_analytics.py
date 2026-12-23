"""
Patient Longitudinal Records & Excel Workbook (.xlsx) Generator
===============================================================
Aggregates current and previous patient analyses from the database:
  - Total distinct patients and total analyses run
  - Condition / problem groupings (how many patients share each problem type)
  - Per-patient check frequency (how many times each patient analyzed reports)
  - Current vs. previous risk score delta & cross-report learned patterns
Builds a multi-sheet .xlsx file via openpyxl and saves it into the database.
"""
from datetime import datetime, timezone
import io
from typing import Any, Dict, List, Optional

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from sqlalchemy.orm import Session

import models


def compute_analytics_snapshot(
    db: Session,
    scope: str = "clinic",
    current_user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Build structured patient analytics from current and previous DB reports."""
    query = db.query(models.Report).filter(models.Report.is_deleted == False)
    if scope == "personal" and current_user_id is not None:
        query = query.filter(models.Report.user_id == current_user_id)

    reports = query.order_by(models.Report.timestamp.asc(), models.Report.id.asc()).all()
    users_by_id = {u.id: u for u in db.query(models.User).all()}

    patient_buckets: Dict[str, Dict[str, Any]] = {}
    problem_buckets: Dict[str, Dict[str, Any]] = {}
    longitudinal_rows: List[Dict[str, Any]] = []

    for rep in reports:
        user_obj = users_by_id.get(rep.user_id) if rep.user_id is not None else None
        p_key = f"user:{rep.user_id}" if rep.user_id is not None else f"anon:{(rep.patient_name or 'Unknown').strip().lower()}"
        p_name = rep.patient_name or (user_obj.name if user_obj else None) or f"Patient #{rep.user_id or rep.id}"
        p_email = user_obj.email if user_obj else "N/A"

        bucket = patient_buckets.setdefault(
            p_key,
            {
                "patient_key": p_key,
                "user_id": rep.user_id,
                "patient_name": p_name,
                "email": p_email,
                "reports": [],
                "serious_conditions": [],
                "problems": [],
                "domains": set(),
            },
        )
        # Prefer explicit extracted patient name when available
        if rep.patient_name:
            bucket["patient_name"] = rep.patient_name
        bucket["reports"].append(rep)

        intake = rep.clinical_intake or {}
        rep_conditions = [
            str(c).strip()
            for c in (intake.get("serious_conditions") or [])
            if str(c).strip() and str(c).strip().lower() not in ("none", "none_of_the_above")
        ]
        for cond in rep_conditions:
            if cond not in bucket["serious_conditions"]:
                bucket["serious_conditions"].append(cond)

        disease_label = (rep.disease_type or "General Health").strip()
        if disease_label not in bucket["problems"]:
            bucket["problems"].append(disease_label)

        lp = rep.learned_patterns or {}
        for dom in (lp.get("current_domains") or []):
            bucket["domains"].add(dom)

        # Problem / Condition Aggregation ("how many have same problem & what type")
        problem_keys = [disease_label] + [f"Reported: {c.replace('_', ' ').title()}" for c in rep_conditions]
        for prob_name in dict.fromkeys(problem_keys):
            pb = problem_buckets.setdefault(
                prob_name,
                {
                    "problem_type": prob_name,
                    "patient_keys": set(),
                    "patient_names": [],
                    "analyses_count": 0,
                    "risk_scores": [],
                },
            )
            pb["analyses_count"] += 1
            pb["risk_scores"].append(float(rep.risk_score or 0.0))
            if p_key not in pb["patient_keys"]:
                pb["patient_keys"].add(p_key)
                pb["patient_names"].append(bucket["patient_name"])

    # Per-patient summary + visit-indexed longitudinal history
    patient_summaries: List[Dict[str, Any]] = []
    for bucket in patient_buckets.values():
        reps = bucket["reports"]
        latest = reps[-1]
        previous = reps[-2] if len(reps) >= 2 else None
        latest_risk = round(float(latest.risk_score or 0.0), 1)
        prev_risk = round(float(previous.risk_score or 0.0), 1) if previous else None
        risk_delta = round(latest_risk - prev_risk, 1) if prev_risk is not None else None

        patient_summaries.append({
            "user_id": bucket["user_id"],
            "patient_name": bucket["patient_name"],
            "email": bucket["email"],
            "times_checked": len(reps),
            "serious_conditions": bucket["serious_conditions"],
            "problems_detected": bucket["problems"],
            "latest_problem": latest.disease_type or "General Health",
            "latest_status": latest.overall_status or "Reviewed",
            "latest_risk_score": latest_risk,
            "previous_risk_score": prev_risk,
            "risk_delta": risk_delta,
            "first_checked_at": reps[0].timestamp.isoformat() if reps[0].timestamp else None,
            "latest_checked_at": latest.timestamp.isoformat() if latest.timestamp else None,
            "domains_analyzed": sorted(bucket["domains"]),
        })

        for visit_idx, rep in enumerate(reps, start=1):
            params = rep.extracted_parameters or []
            abnormal_cnt = sum(
                1 for p in params
                if isinstance(p, dict)
                and str(p.get("computed_status") or p.get("status") or "").lower()
                in ("high", "low", "abnormal", "out_of_range", "borderline")
            )
            rep_intake = rep.clinical_intake or {}
            rep_conds = [
                str(c).strip()
                for c in (rep_intake.get("serious_conditions") or [])
                if str(c).strip() and str(c).strip().lower() not in ("none", "none_of_the_above")
            ]
            lp = rep.learned_patterns or {}
            pattern_names = [
                pat.get("pattern")
                for pat in (lp.get("cross_panel_patterns") or [])
                if isinstance(pat, dict) and pat.get("pattern")
            ]
            longitudinal_rows.append({
                "report_id": rep.id,
                "user_id": rep.user_id,
                "patient_name": rep.patient_name or bucket["patient_name"],
                "email": bucket["email"],
                "visit_number": visit_idx,
                "analysis_stage": "Current" if visit_idx == len(reps) else "Previous",
                "timestamp": rep.timestamp.isoformat() if rep.timestamp else None,
                "pdf_filename": rep.pdf_filename or "Uploaded PDF",
                "problem_type": rep.disease_type or "General Health",
                "risk_score": round(float(rep.risk_score or 0.0), 1),
                "overall_status": rep.overall_status or "Reviewed",
                "serious_conditions": rep_conds,
                "parameters_count": len(params),
                "abnormal_count": abnormal_cnt,
                "cross_panel_patterns": pattern_names,
            })

    patient_summaries.sort(key=lambda x: (-x["times_checked"], -(x["latest_risk_score"] or 0.0)))
    longitudinal_rows.sort(key=lambda x: (x["timestamp"] or "", x["report_id"] or 0), reverse=True)

    problem_breakdown: List[Dict[str, Any]] = []
    for pb in problem_buckets.values():
        scores = pb["risk_scores"]
        problem_breakdown.append({
            "problem_type": pb["problem_type"],
            "patient_count": len(pb["patient_keys"]),
            "analyses_count": pb["analyses_count"],
            "avg_risk_score": round(sum(scores) / len(scores), 1) if scores else 0.0,
            "max_risk_score": round(max(scores), 1) if scores else 0.0,
            "patient_names": pb["patient_names"],
        })
    problem_breakdown.sort(key=lambda x: (-x["patient_count"], -x["analyses_count"]))

    if scope == "clinic":
        learned_stats = (
            db.query(models.LearnedParameterStat)
            .order_by(models.LearnedParameterStat.seen_count.desc())
            .all()
        )
        learned_catalog = [
            {
                "canonical_key": s.canonical_key,
                "domain": s.domain,
                "seen_count": s.seen_count or 0,
                "abnormal_count": s.abnormal_count or 0,
                "display_names": s.display_names or [],
                "units_seen": s.units_seen or [],
                "associated_conditions": s.associated_conditions or [],
            }
            for s in learned_stats
        ]
    else:
        personal_params: Dict[str, Dict[str, Any]] = {}
        for rep in reports:
            for p in (rep.extracted_parameters or []):
                if not isinstance(p, dict) or not p.get("name"):
                    continue
                pname = str(p.get("canonical_name") or p.get("name")).strip()
                entry = personal_params.setdefault(
                    pname,
                    {
                        "canonical_key": pname,
                        "domain": "personal_report",
                        "seen_count": 0,
                        "abnormal_count": 0,
                        "display_names": [],
                        "units_seen": [],
                        "associated_conditions": [],
                    },
                )
                entry["seen_count"] += 1
                st = str(p.get("computed_status") or p.get("status") or "").lower()
                if st in ("high", "low", "abnormal", "out_of_range", "borderline"):
                    entry["abnormal_count"] += 1
                if p.get("name") and p.get("name") not in entry["display_names"]:
                    entry["display_names"].append(p.get("name"))
                if p.get("unit") and p.get("unit") not in entry["units_seen"]:
                    entry["units_seen"].append(p.get("unit"))
        learned_catalog = sorted(personal_params.values(), key=lambda x: -x["seen_count"])

    all_scores = [float(r.risk_score or 0.0) for r in reports]
    avg_risk = round(sum(all_scores) / len(all_scores), 1) if all_scores else 0.0
    high_risk_count = sum(1 for s in all_scores if s >= 70.0)

    return {
        "scope": scope,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_patients": len(patient_summaries),
        "total_analyses": len(reports),
        "average_risk_score": avg_risk,
        "high_risk_analyses": high_risk_count,
        "distinct_problems_count": len(problem_breakdown),
        "top_problem": problem_breakdown[0]["problem_type"] if problem_breakdown else None,
        "problem_breakdown": problem_breakdown,
        "patient_summaries": patient_summaries,
        "longitudinal_history": longitudinal_rows,
        "learned_parameter_catalog": learned_catalog,
    }


def _style_sheet(ws, headers: List[str]) -> None:
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF", size=11)
    ws.append(headers)
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")
    ws.freeze_panes = "A2"


def _autofit_columns(ws) -> None:
    for col in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col[0].column)
        for cell in col:
            val_str = str(cell.value or "")
            max_len = max(max_len, min(len(val_str), 55))
        ws.column_dimensions[col_letter].width = max(14, max_len + 4)


def build_excel_workbook_bytes(snapshot: Dict[str, Any]) -> bytes:
    """Create a styled multi-sheet Excel (.xlsx) workbook from an analytics snapshot."""
    wb = Workbook()

    # Sheet 1: Overview Summary
    ws_overview = wb.active
    ws_overview.title = "Overview Summary"
    _style_sheet(ws_overview, ["Metric", "Value"])
    overview_rows = [
        ("Report Scope", snapshot.get("scope", "clinic")),
        ("Generated At (UTC)", snapshot.get("generated_at", "")),
        ("Total Patients", snapshot.get("total_patients", 0)),
        ("Total Report Analyses Taken", snapshot.get("total_analyses", 0)),
        ("Distinct Problem Types", snapshot.get("distinct_problems_count", 0)),
        ("Most Common Problem", snapshot.get("top_problem") or "None"),
        ("Average Risk Score (0-100)", snapshot.get("average_risk_score", 0.0)),
        ("High Risk Analyses (>= 70)", snapshot.get("high_risk_analyses", 0)),
    ]
    for metric, val in overview_rows:
        ws_overview.append([metric, val])
    _autofit_columns(ws_overview)

    # Sheet 2: Problem Breakdown (How many patients have the same problem & what type)
    ws_problems = wb.create_sheet("Problem Breakdown")
    _style_sheet(
        ws_problems,
        [
            "Problem / Condition Type",
            "Patients With Same Problem",
            "Total Analyses",
            "Average Risk Score",
            "Max Risk Score",
            "Patients Affected",
        ],
    )
    for item in snapshot.get("problem_breakdown") or []:
        ws_problems.append([
            item.get("problem_type"),
            item.get("patient_count", 0),
            item.get("analyses_count", 0),
            item.get("avg_risk_score", 0.0),
            item.get("max_risk_score", 0.0),
            ", ".join(item.get("patient_names") or []),
        ])
    _autofit_columns(ws_problems)

    # Sheet 3: Patient Check Counts (How many times each single patient checked / analyzed)
    ws_patients = wb.create_sheet("Patient Check Counts")
    _style_sheet(
        ws_patients,
        [
            "User ID",
            "Patient Name",
            "Email",
            "Times Checked (Analyses Count)",
            "Serious Conditions Reported",
            "Latest Problem Type",
            "Latest Risk Score",
            "Previous Risk Score",
            "Risk Change (Delta)",
            "Latest Status",
            "First Analysis Date",
            "Latest Analysis Date",
            "All Problems Detected",
        ],
    )
    for p in snapshot.get("patient_summaries") or []:
        ws_patients.append([
            p.get("user_id") if p.get("user_id") is not None else "N/A",
            p.get("patient_name"),
            p.get("email"),
            p.get("times_checked", 0),
            ", ".join(p.get("serious_conditions") or []) or "None",
            p.get("latest_problem"),
            p.get("latest_risk_score"),
            p.get("previous_risk_score") if p.get("previous_risk_score") is not None else "N/A",
            p.get("risk_delta") if p.get("risk_delta") is not None else "N/A",
            p.get("latest_status"),
            p.get("first_checked_at") or "",
            p.get("latest_checked_at") or "",
            ", ".join(p.get("problems_detected") or []),
        ])
    _autofit_columns(ws_patients)

    # Sheet 4: Current & Previous Analysis History (Every analysis per person)
    ws_history = wb.create_sheet("Current & Previous History")
    _style_sheet(
        ws_history,
        [
            "Report ID",
            "Patient Name",
            "Email",
            "Check #",
            "Stage",
            "Timestamp (UTC)",
            "Report PDF",
            "Problem Type",
            "Risk Score",
            "Overall Status",
            "Serious Conditions Context",
            "Parameters Extracted",
            "Abnormal Parameters",
            "Learned Cross-Report Patterns",
        ],
    )
    for row in snapshot.get("longitudinal_history") or []:
        ws_history.append([
            row.get("report_id"),
            row.get("patient_name"),
            row.get("email"),
            row.get("visit_number"),
            row.get("analysis_stage"),
            row.get("timestamp") or "",
            row.get("pdf_filename"),
            row.get("problem_type"),
            row.get("risk_score"),
            row.get("overall_status"),
            ", ".join(row.get("serious_conditions") or []) or "None",
            row.get("parameters_count", 0),
            row.get("abnormal_count", 0),
            ", ".join(row.get("cross_panel_patterns") or []) or "None",
        ])
    _autofit_columns(ws_history)

    # Sheet 5: Learned Adaptive Parameter Schemas
    ws_params = wb.create_sheet("Adaptive Parameter Schemas")
    _style_sheet(
        ws_params,
        [
            "Canonical Key",
            "Clinical Domain",
            "Times Observed",
            "Abnormal Occurrences",
            "Report Label Variations Seen",
            "Units Seen",
            "Associated Problems",
        ],
    )
    for stat in snapshot.get("learned_parameter_catalog") or []:
        ws_params.append([
            stat.get("canonical_key"),
            stat.get("domain"),
            stat.get("seen_count", 0),
            stat.get("abnormal_count", 0),
            ", ".join(stat.get("display_names") or []),
            ", ".join(stat.get("units_seen") or []),
            ", ".join(stat.get("associated_conditions") or []),
        ])
    _autofit_columns(ws_params)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def save_excel_export_to_db(
    db: Session,
    created_by_user_id: int,
    scope: str = "clinic",
) -> models.AnalyticsExcelExport:
    """Generate the multi-sheet Excel workbook and persist it in the database."""
    snapshot = compute_analytics_snapshot(db, scope=scope, current_user_id=created_by_user_id)
    xlsx_bytes = build_excel_workbook_bytes(snapshot)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    filename = f"tony_health_patient_records_{scope}_{stamp}.xlsx"

    export_summary = {
        "total_patients": snapshot["total_patients"],
        "total_analyses": snapshot["total_analyses"],
        "distinct_problems_count": snapshot["distinct_problems_count"],
        "top_problem": snapshot["top_problem"],
        "average_risk_score": snapshot["average_risk_score"],
        "high_risk_analyses": snapshot["high_risk_analyses"],
    }

    record = models.AnalyticsExcelExport(
        filename=filename,
        scope=scope,
        created_by_user_id=created_by_user_id,
        total_patients=snapshot["total_patients"],
        total_analyses=snapshot["total_analyses"],
        summary_json=export_summary,
        xlsx_content=xlsx_bytes,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record
