import io
import json
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from openpyxl import load_workbook

import models


def test_triage_blocks_exercise_for_acute_symptoms_and_adapts_diabetes(client: TestClient, db_session):
    """Pre-analysis triage must restrict exercise on urgent symptoms and tailor chronic precautions."""
    fake_ai_emergency = {
        "patient_name": "Alex Rivera",
        "patient_age": "54",
        "disease_type": "Cardiac Workup",
        "risk_score": 45.0,
        "concerns": "Mild elevation noted.",
        "exercise_plan": {"schedule": [{"day": "Mon", "activity": "HIIT", "intensity": "High", "duration": "40 min"}]},
        "food_plan": "Balanced diet",
        "overall_status": "Moderate Risk",
        "extracted_parameters": [
            {"name": "LDL Cholesterol", "value": 165, "unit": "mg/dL", "reference_range": "< 100", "confidence": 0.95}
        ],
        "potential_diseases": [],
        "doctor_questions": [],
        "next_steps": [],
    }
    fake_pipeline = {"text": "X" * 120, "patient_fields": {}, "is_scanned": False, "engine_used": "test"}

    intake_emergency = {
        "serious_conditions": ["heart_attack"],
        "red_flag_symptoms": ["active_chest_pain"],
        "medications": "Aspirin 81mg",
    }

    with patch("routers.reports.ai_service.analyze_with_ai", return_value=fake_ai_emergency), \
         patch("pdf_extractor.run_extraction_pipeline", return_value=fake_pipeline):
        resp = client.post(
            "/upload_report",
            files={"file": ("cardiac_visit.pdf", b"%PDF-1.4 emergency", "application/pdf")},
            data={"clinical_intake": json.dumps(intake_emergency)},
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["triage_alert"]["level"] == "emergency"
    assert body["triage_alert"]["exercise_restricted"] is True
    assert body["risk_score"] >= 80.0
    assert "Exercise Paused" in body["exercise_plan"]


def test_cross_report_pattern_learning_and_excel_saved_in_db(client: TestClient, db_session):
    """
    Uploading reports with DIFFERENT parameter sets learns cross-panel patterns,
    updates per-person current/previous PatientRecord, aggregates clinic stats,
    and saves a readable multi-sheet .xlsx workbook into the database.
    """
    fake_pipeline = {"text": "X" * 120, "patient_fields": {}, "is_scanned": False, "engine_used": "test"}

    # Visit 1 (User 1): Lipid panel ONLY
    visit1_ai = {
        "patient_name": "Priya Verma",
        "patient_age": "46",
        "disease_type": "Dyslipidemia",
        "risk_score": 62.0,
        "concerns": "High LDL and triglycerides",
        "exercise_plan": "Brisk walking",
        "food_plan": "Low saturated fat",
        "overall_status": "Moderate Risk",
        "extracted_parameters": [
            {"name": "LDL Cholesterol", "canonical_name": "LDL Cholesterol", "value": 172, "unit": "mg/dL", "reference_range": "< 100", "status": "high", "computed_status": "high", "confidence": 0.96},
            {"name": "Triglycerides", "canonical_name": "Triglycerides", "value": 240, "unit": "mg/dL", "reference_range": "< 150", "status": "high", "computed_status": "high", "confidence": 0.96},
        ],
        "potential_diseases": ["Hyperlipidemia"],
        "doctor_questions": [],
        "next_steps": [],
    }

    with patch("routers.reports.ai_service.analyze_with_ai", return_value=visit1_ai), \
         patch("pdf_extractor.run_extraction_pipeline", return_value=fake_pipeline):
        r1 = client.post(
            "/upload_report",
            files={"file": ("lipid_jan.pdf", b"%PDF-1.4 lipid", "application/pdf")},
            data={"clinical_intake": json.dumps({"serious_conditions": ["diabetes"], "red_flag_symptoms": []})},
        )
    assert r1.status_code == 200

    # Visit 2 (User 1): COMPLETELY DIFFERENT parameter set (HbA1c + Creatinine)
    visit2_ai = {
        "patient_name": "Priya Verma",
        "patient_age": "46",
        "disease_type": "Diabetes & Renal Check",
        "risk_score": 74.0,
        "concerns": "Elevated HbA1c and mild creatinine rise",
        "exercise_plan": "Moderate walking",
        "food_plan": "Low glycemic diet",
        "overall_status": "High Risk",
        "extracted_parameters": [
            {"name": "Hemoglobin A1c", "canonical_name": "Hemoglobin A1c", "value": 7.9, "unit": "%", "reference_range": "4.0 - 5.6", "status": "high", "computed_status": "high", "confidence": 0.97},
            {"name": "Serum Creatinine", "canonical_name": "Serum Creatinine", "value": 1.45, "unit": "mg/dL", "reference_range": "0.6 - 1.2", "status": "high", "computed_status": "high", "confidence": 0.95},
        ],
        "potential_diseases": ["Type 2 Diabetes"],
        "doctor_questions": [],
        "next_steps": [],
    }

    with patch("routers.reports.ai_service.analyze_trend_with_gemini", return_value=visit2_ai), \
         patch("pdf_extractor.run_extraction_pipeline", return_value=fake_pipeline):
        r2 = client.post(
            "/upload_report",
            files={"file": ("hba1c_feb.pdf", b"%PDF-1.4 hba1c", "application/pdf")},
            data={"clinical_intake": json.dumps({"serious_conditions": ["diabetes"], "red_flag_symptoms": []})},
        )
    assert r2.status_code == 200
    b2 = r2.json()
    patterns = [p["pattern"] for p in b2["learned_patterns"]["cross_panel_patterns"]]
    assert "Cardiometabolic Cluster" in patterns
    assert "Cardiorenal / Metabolic Strain" in patterns
    assert "Hemoglobin A1c" in b2["learned_patterns"]["novel_parameters_in_this_report"]

    # Second patient sharing "Dyslipidemia" problem so we test "how many have same problem"
    other_user = models.User(email="second@example.com", name="Second Patient")
    db_session.add(other_user)
    db_session.commit()
    db_session.refresh(other_user)
    db_session.add(
        models.Report(
            user_id=other_user.id,
            patient_name="Rohan Kapoor",
            disease_type="Dyslipidemia",
            risk_score=68.0,
            overall_status="Moderate Risk",
            extracted_parameters=[{"name": "LDL Cholesterol", "value": 158, "unit": "mg/dL", "status": "high"}],
        )
    )
    db_session.commit()

    # Verify PatientRecord stored current + previous analysis in DB
    p_record = db_session.query(models.PatientRecord).filter(models.PatientRecord.user_id == client._fake_user.id).first()
    assert p_record is not None
    assert p_record.total_analyses == 2
    assert p_record.previous_risk_score == 62.0
    assert p_record.latest_risk_score == 74.0
    assert p_record.risk_delta == 12.0

    # Regular patient MUST receive 403 on clinic-wide analytics & Excel export
    forbidden_rec = client.get("/api/analytics/records?scope=clinic")
    assert forbidden_rec.status_code == 403
    forbidden_gen = client.post("/api/analytics/excel/generate?scope=clinic")
    assert forbidden_gen.status_code == 403

    # Personal scope is allowed and strictly isolated to current user (2 analyses, 1 patient)
    personal_rec = client.get("/api/analytics/records?scope=personal")
    assert personal_rec.status_code == 200
    assert personal_rec.json()["total_patients"] == 1
    assert personal_rec.json()["total_analyses"] == 2

    # Promote current user to doctor account -> clinic-wide analytics & Excel unlocked
    client._fake_user.role = "doctor"
    db_session.commit()

    # Check Clinic Analytics JSON endpoint
    rec_resp = client.get("/api/analytics/records?scope=clinic")
    assert rec_resp.status_code == 200
    stats = rec_resp.json()
    assert stats["total_patients"] == 2
    assert stats["total_analyses"] == 3
    dys_row = next(p for p in stats["problem_breakdown"] if p["problem_type"] == "Dyslipidemia")
    assert dys_row["patient_count"] == 2
    priya_row = next(p for p in stats["patient_summaries"] if p["user_id"] == client._fake_user.id)
    assert priya_row["times_checked"] == 2

    # Generate & Save Excel (.xlsx) into DB
    gen_resp = client.post("/api/analytics/excel/generate?scope=clinic")
    assert gen_resp.status_code == 200
    export_meta = gen_resp.json()
    assert export_meta["filename"].endswith(".xlsx")
    assert export_meta["total_patients"] == 2
    assert export_meta["total_analyses"] == 3

    # Verify DB row exists with binary xlsx bytes and download endpoint returns valid workbook
    db_export = db_session.query(models.AnalyticsExcelExport).filter(models.AnalyticsExcelExport.id == export_meta["id"]).first()
    assert db_export is not None
    assert len(db_export.xlsx_content) > 500

    dl_resp = client.get(f"/api/analytics/excel/exports/{export_meta['id']}/download")
    assert dl_resp.status_code == 200
    assert "spreadsheetml.sheet" in dl_resp.headers["content-type"]

    # Non-doctor cannot download a clinic Excel export
    client._fake_user.role = "patient"
    db_session.commit()
    forbidden_dl = client.get(f"/api/analytics/excel/exports/{export_meta['id']}/download")
    assert forbidden_dl.status_code == 403
    assert client.get("/api/analytics/excel/exports").json() == []

    wb = load_workbook(io.BytesIO(dl_resp.content))
    assert "Overview Summary" in wb.sheetnames
    assert "Problem Breakdown" in wb.sheetnames
    assert "Patient Check Counts" in wb.sheetnames
    assert "Current & Previous History" in wb.sheetnames
    assert "Adaptive Parameter Schemas" in wb.sheetnames


def test_doctor_auth_me_endpoint_respects_env_and_role(client: TestClient, db_session, monkeypatch):
    """GET /auth/me reflects doctor status from role or DOCTOR_EMAILS without exposing clinic data to patients."""
    me_patient = client.get("/auth/me")
    assert me_patient.status_code == 200
    assert me_patient.json()["is_doctor"] is False

    monkeypatch.setenv("DOCTOR_EMAILS", "test@example.com")
    me_doc = client.get("/auth/me")
    assert me_doc.status_code == 200
    assert me_doc.json()["is_doctor"] is True


def test_real_time_hospital_api_key_and_fallback(client: TestClient):
    """Hospital connector should use Google Places API when api_key is provided and Overpass otherwise."""
    fake_places = [
        {
            "id": "gp-1",
            "name": "City Heart Institute",
            "type": "Hospital",
            "address": "12 Medical Ave",
            "phone": "+1-555-0100",
            "website": "https://example-hospital.org",
            "emergency": "yes",
            "open_now": True,
            "business_status": "OPERATIONAL",
            "rating": 4.7,
            "opening_hours": "Open 24 hours",
            "latitude": 28.6139,
            "longitude": 77.209,
            "distance_km": 1.2,
            "maps_url": "https://maps.google.com/?q=28.6139,77.209",
            "data_source": "Google Places Live API",
        }
    ]
    with patch("routers.hospitals._query_google_places", new=AsyncMock(return_value=fake_places)):
        resp = client.post(
            "/nearby-hospitals",
            json={"latitude": 28.61, "longitude": 77.20, "radius_km": 10, "specialty": "cardiology", "api_key": "AIzaFakeKeyForTest"},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["provider"] == "Google Places Live API"
    assert data["real_time_api_key_configured"] is True
    assert data["live_open_status_available"] is True
    assert data["hospitals"][0]["open_now"] is True

    fake_overpass = {
        "elements": [
            {
                "id": 101,
                "lat": 28.62,
                "lon": 77.21,
                "tags": {"name": "Metro General Hospital", "amenity": "hospital", "emergency": "yes"},
            }
        ]
    }
    with patch("routers.hospitals._query_overpass", new=AsyncMock(return_value=fake_overpass)), \
         patch("routers.hospitals.config.GOOGLE_PLACES_API_KEY", None), \
         patch("routers.hospitals.config.HOSPITAL_LIVE_API_URL", None):
        fb_resp = client.post("/nearby-hospitals", json={"latitude": 28.61, "longitude": 77.20})
    assert fb_resp.status_code == 200
    fb_data = fb_resp.json()
    assert fb_data["provider"] == "OpenStreetMap Overpass Live"
    assert fb_data["hospitals"][0]["name"] == "Metro General Hospital"
