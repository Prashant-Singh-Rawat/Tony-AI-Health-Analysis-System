"""
Unit and integration tests for dynamic open-schema extraction, scanned PDF fallback,
and deterministic clinical/numeric verification.
"""
import json
from unittest.mock import patch

from fastapi.testclient import TestClient

import ai_service
from clinical_validator import (
    evaluate_parameter,
    parse_numeric_value,
    parse_reference_range,
    validate_and_ground_analysis,
)


def test_parse_numeric_and_ranges():
    assert parse_numeric_value("14.2") == (14.2, None)
    assert parse_numeric_value("14,200") == (14200.0, None)
    assert parse_numeric_value("< 0.5") == (0.5, "<")
    assert parse_numeric_value("Positive") == (None, None)

    assert parse_reference_range("12.0 - 16.0 g/dL") == {"kind": "interval", "low": 12.0, "high": 16.0}
    assert parse_reference_range("< 200 mg/dL") == {"kind": "upper", "inclusive": False, "high": 200.0}
    assert parse_reference_range(">= 40") == {"kind": "lower", "inclusive": True, "low": 40.0}
    assert parse_reference_range("Non-reactive") == {"kind": "qualitative_negative"}
    assert parse_reference_range("Not Found") is None


def test_deterministic_discrepancy_and_missing_ranges():
    # Printed flag says NORMAL, but numeric value is above printed "< 200"
    param = evaluate_parameter({
        "name": "Total Cholesterol",
        "value": 245,
        "unit": "mg/dL",
        "reference_range": "< 200",
        "reported_flag": "NORMAL",
        "confidence": 0.95,
        "evidence_snippet": "Total Cholesterol 245 mg/dL < 200 NORMAL",
    })
    assert param["computed_status"] == "high"
    assert param["status"] == "high"
    assert param["flag_discrepancy"] is not None

    # Missing reference range -> unknown status, never fabricated
    no_ref = evaluate_parameter({
        "name": "Custom Marker X",
        "value": 18.5,
        "unit": "U/mL",
        "reference_range": None,
        "reported_flag": None,
        "confidence": 0.62,
    })
    assert no_ref["computed_status"] == "unknown"
    assert no_ref["reference_range"] is None

    grounded = validate_and_ground_analysis({
        "extracted_parameters": [param, no_ref],
        "risk_score": 10.0,
        "concerns": "Initial review.",
    })
    assert grounded["validation_summary"]["partial_risk_score"] is True
    assert len(grounded["validation_summary"]["discrepancies"]) == 1
    assert any("Custom Marker X" in item for item in grounded["missing_or_unclear_items"])
    assert "partial" in grounded["concerns"].lower()


def test_open_schema_unseen_panel_extraction():
    """Verify arbitrary/unseen panels (Thyroid + Iron + Vitamin D + Anti-TPO) extract cleanly."""
    mock_payload = {
        "patient_name": None,
        "patient_age": None,
        "gender": None,
        "hospital": "Metro Diagnostics",
        "doctor": None,
        "report_date": "12-10-2026",
        "disease_type": "Endocrine & Micronutrient Panel",
        "risk_score": 35.0,
        "overall_status": "Moderate Risk",
        "extracted_parameters": [
            {
                "name": "Thyroid Stimulating Hormone (TSH)",
                "canonical_name": "TSH",
                "value": 6.8,
                "unit": "mIU/L",
                "reference_range": "0.4 - 4.5",
                "reported_flag": "HIGH",
                "confidence": 0.97,
                "evidence_snippet": "TSH | 6.8 mIU/L | 0.4 - 4.5 | HIGH",
            },
            {
                "name": "Serum Ferritin",
                "canonical_name": "Ferritin",
                "value": 11.2,
                "unit": "ng/mL",
                "reference_range": "15 - 150",
                "reported_flag": "LOW",
                "confidence": 0.94,
                "evidence_snippet": "Serum Ferritin | 11.2 ng/mL | 15 - 150 | LOW",
            },
            {
                "name": "25-OH Vitamin D",
                "canonical_name": "Vitamin D",
                "value": 34.0,
                "unit": "ng/mL",
                "reference_range": "30 - 100",
                "reported_flag": "NORMAL",
                "confidence": 0.96,
                "evidence_snippet": "25-OH Vitamin D | 34.0 ng/mL | 30 - 100",
            },
            {
                "name": "Anti-TPO Antibodies",
                "canonical_name": "Anti-TPO",
                "value": 42.0,
                "unit": "IU/mL",
                "reference_range": None,
                "reported_flag": None,
                "confidence": 0.88,
                "evidence_snippet": "Anti-TPO Antibodies | 42.0 IU/mL",
            },
        ],
        "potential_diseases": ["Subclinical hypothyroidism", "Iron depletion"],
        "concerns": "TSH is elevated at 6.8 mIU/L and Serum Ferritin is low at 11.2 ng/mL.",
        "exercise_plan": {"schedule": [], "plan_overview": {}, "guidelines": [], "benefits": []},
        "food_plan": {"daily_meals": [], "nutrition_overview": {}, "recommendations": {}},
        "doctor_questions": ["Should we repeat TSH and free T4 in 6 weeks?"],
        "next_steps": ["Discuss iron supplementation with physician."],
    }

    report_text = (
        "Metro Diagnostics\n"
        "Thyroid Stimulating Hormone (TSH) | 6.8 | mIU/L | 0.4 - 4.5 | HIGH\n"
        "Serum Ferritin | 11.2 | ng/mL | 15 - 150 | LOW\n"
        "25-OH Vitamin D | 34.0 | ng/mL | 30 - 100 | NORMAL\n"
        "Anti-TPO Antibodies | 42.0 | IU/mL\n"
    )

    with patch("ai_service._call_gemini", return_value=json.dumps(mock_payload)):
        result = ai_service.analyze_with_ai(
            extracted_text=report_text,
            patient_fields={},
            is_scanned=False,
        )

    assert len(result["extracted_parameters"]) == 4
    by_name = {p["name"]: p for p in result["extracted_parameters"]}
    assert by_name["Thyroid Stimulating Hormone (TSH)"]["computed_status"] == "high"
    assert by_name["Serum Ferritin"]["computed_status"] == "low"
    assert by_name["25-OH Vitamin D"]["computed_status"] == "normal"
    assert by_name["Anti-TPO Antibodies"]["computed_status"] == "unknown"
    assert result["validation_summary"]["partial_risk_score"] is True


def test_scanned_pdf_fallback_upload_route(client: TestClient):
    """
    When PDF extraction indicates a scanned PDF (< 150 chars), /upload_report should still
    allow multimodal analysis via analyze_with_ai(is_scanned=True, pdf_bytes=...) without fabricating.
    """
    fake_pipeline = {
        "text": "",
        "patient_fields": {},
        "is_scanned": True,
        "engine_used": "pypdf2",
    }
    fake_ai_result = {
        "patient_name": None,
        "patient_age": None,
        "disease_type": "Lipid Panel",
        "risk_score": 45.0,
        "concerns": "LDL is slightly elevated. Note: Risk assessment is partial.",
        "exercise_plan": "Walk 30 mins daily",
        "food_plan": "Reduce saturated fats",
        "overall_status": "Moderate Risk",
        "extracted_parameters": [
            {
                "name": "LDL Cholesterol",
                "canonical_name": "LDL",
                "value": 148,
                "unit": "mg/dL",
                "reference_range": "< 100",
                "reported_flag": "HIGH",
                "computed_status": "high",
                "status": "high",
                "confidence": 0.72,
                "evidence_snippet": "LDL 148 mg/dL < 100",
            }
        ],
        "potential_diseases": [],
        "missing_or_unclear_items": [
            "LDL Cholesterol: low extraction confidence (72%); verify against original PDF.",
            "Document was processed as a scanned/image PDF; confirm decimal points and units against the original copy.",
        ],
        "validation_summary": {"partial_risk_score": True, "is_scanned": True},
        "tabular_model_signal": None,
    }

    with patch("pdf_extractor.run_extraction_pipeline", return_value=fake_pipeline), \
         patch("routers.reports.ai_service.analyze_with_ai", return_value=fake_ai_result) as mock_ai, \
         patch("routers.reports.n8n_service.process_report_webhooks", return_value=None):
        response = client.post(
            "/upload_report",
            files={"file": ("scanned_panel.pdf", b"%PDF-1.4 scanned image bytes", "application/pdf")},
        )

    assert response.status_code == 200
    mock_ai.assert_called_once()
    call_kwargs = mock_ai.call_args.kwargs
    assert call_kwargs["is_scanned"] is True
    assert call_kwargs["pdf_bytes"] == b"%PDF-1.4 scanned image bytes"

    body = response.json()
    assert body["is_scanned_pdf"] is True
    assert len(body["missing_or_unclear_items"]) == 2
    assert body["extracted_parameters"][0]["computed_status"] == "high"


def test_second_pass_audit_and_qualitative_out_of_range():
    """Verify second-pass audit fixes misread extreme decimals and qualitative results map to out_of_range."""
    qual = evaluate_parameter({
        "name": "Urine Protein",
        "value": "Positive",
        "unit": None,
        "reference_range": "Negative",
        "reported_flag": None,
        "confidence": 0.92,
    })
    assert qual["computed_status"] == "out_of_range"

    pass1 = {
        "disease_type": "Metabolic Panel",
        "risk_score": 50.0,
        "overall_status": "Moderate Risk",
        "extracted_parameters": [
            {
                "name": "Serum Creatinine",
                "canonical_name": "Creatinine",
                "value": 9.5,  # Misread decimal (should be 0.95) -> > 3x upper 1.3 triggers audit
                "unit": "mg/dL",
                "reference_range": "0.6 - 1.3",
                "reported_flag": None,
                "confidence": 0.65,
                "evidence_snippet": "Serum Creatinine | 0.95 mg/dL | 0.6 - 1.3",
            }
        ],
        "potential_diseases": [],
        "concerns": "Creatinine noted.",
        "exercise_plan": {},
        "food_plan": {},
        "doctor_questions": [],
        "next_steps": [],
    }
    pass2_audit = {
        "verified_parameters": [
            {
                "name": "Serum Creatinine",
                "canonical_name": "Creatinine",
                "value": 0.95,
                "unit": "mg/dL",
                "reference_range": "0.6 - 1.3",
                "reported_flag": "NORMAL",
                "confidence": 0.96,
                "evidence_snippet": "Serum Creatinine | 0.95 mg/dL | 0.6 - 1.3",
            }
        ]
    }

    with patch("ai_service._call_gemini", side_effect=[json.dumps(pass1), json.dumps(pass2_audit)]):
        result = ai_service.analyze_with_ai(
            extracted_text="Patient Report\nSerum Creatinine | 0.95 | mg/dL | 0.6 - 1.3",
            patient_fields={},
        )

    assert result.get("audit_applied") is True
    assert result["extracted_parameters"][0]["value"] == 0.95
    assert result["extracted_parameters"][0]["computed_status"] == "normal"
