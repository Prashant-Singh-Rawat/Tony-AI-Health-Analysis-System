"""
AI Medical Report Analysis Service
===================================
Uses Google Gemini (Flash models) for dynamic, open-schema extraction and
clinical interpretation of ANY medical report (digital or scanned PDFs).
"""
import json
import logging
import re
from typing import Any, Dict, List, Optional

from google import genai
from google.genai import types
import config
from clinical_validator import (
    parse_numeric_value,
    parse_reference_range,
    validate_and_ground_analysis,
)
from pdf_extractor import run_extraction_pipeline

logger = logging.getLogger(__name__)

# ─── Gemini Client Setup ──────────────────────────────────────────────────────
_gemini_api_key = config.HEALTH_AI_API
client = None

if _gemini_api_key:
    try:
        client = genai.Client(api_key=_gemini_api_key)
        logger.info("[AI] Gemini client initialized successfully.")
    except Exception as e:
        logger.error(f"[AI] Failed to initialize Gemini client: {e}")
        client = None
else:
    logger.error("[AI] HEALTH_AI_API not set in environment. AI analysis will not work.")

# ─── Model Priority List ──────────────────────────────────────────────────────
# Only Flash models — they share quota and have the highest free tier RPD.
MODELS_TO_TRY = ["models/gemini-2.5-flash", "models/gemini-2.0-flash"]


# ─── Open-Schema System Prompt ────────────────────────────────────────────────
SYSTEM_INSTRUCTION = """You are an expert AI clinical document parser and medical analyst.

YOUR ONLY JOB: Read the medical report provided (text and/or page images) and return a single, complete raw JSON object.

=== ABSOLUTE GROUNDING RULES — NEVER BREAK ===
1. NEVER invent, hallucinate, or guess any patient demographics, lab values, units, or reference ranges not visible in the report.
2. Return ONLY raw JSON — no markdown fences, no commentary.
3. If a field is absent or unreadable, return null (never "Not Found", "Unknown", or "N/A").
4. patient_name MUST come from the VERIFIED PATIENT NAME field if provided.
5. patient_age MUST come from the VERIFIED AGE field if provided.
6. Do NOT restrict extraction to any predefined panel or fixed list of tests. Dynamically extract EVERY clinical parameter, biomarker, vitals metric, or diagnostic finding present in the report (including arbitrary/uncommon tests, vitamins, iron studies, hormones, serology, microbiology, ECG/vitals, etc.).

=== OPEN-SCHEMA PARAMETER EXTRACTION RULES ===
For EVERY clinical parameter or finding found in the document, include an entry in `extracted_parameters` with:
- "name": exact test/parameter name as printed on the report
- "canonical_name": standardized clinical name if recognizable (e.g. "Hemoglobin A1c", "ALT / SGPT", "Serum Ferritin"), otherwise same as "name"
- "value": numeric value (number) if numeric, or exact string result ("Positive", "Non-reactive", "Trace") if qualitative, or null if unreadable
- "unit": exact unit string printed (e.g. "g/dL", "mIU/L", "%") or null if none printed
- "reference_range": exact reference range string printed on the report (e.g. "12.0 - 16.0", "< 200", "Negative") or null if NOT printed (NEVER fabricate a printed range)
- "reported_flag": exact printed flag if shown on report ("LOW", "HIGH", "BORDERLINE", "NORMAL", "ABNORMAL"), else null
- "confidence": float 0.0 to 1.0 reflecting legibility and table row/column alignment certainty
- "evidence_snippet": short verbatim excerpt (<= 120 chars) from the report line/row supporting this parameter

Preserve table row/column alignment carefully so a parameter never pairs with a neighboring row's value or reference range.

=== GROUNDED SUMMARY RULES ===
- `concerns`, `doctor_questions`, and `next_steps` MUST cite ONLY parameters actually extracted in `extracted_parameters`.
- If parameters have missing reference ranges or low scan confidence, state that the assessment is partial rather than overstating certainty.
- `risk_score` is a float 0–100 reflecting abnormal findings severity (5–20 if all normal, higher with clinically significant abnormalities, capped at 100).

=== REQUIRED JSON SCHEMA ===
{
  "patient_name": "string or null",
  "patient_age": "string or null",
  "gender": "string or null",
  "hospital": "string or null",
  "doctor": "string or null",
  "report_date": "string or null",
  "disease_type": "concise label describing the report panel(s) present",
  "risk_score": 0.0,
  "overall_status": "High Risk | Moderate Risk | Low Risk | Improving | Worsening",
  "extracted_parameters": [
    {
      "name": "exact test name",
      "canonical_name": "normalized name",
      "value": 13.5,
      "unit": "g/dL",
      "reference_range": "12.0 - 16.0",
      "reported_flag": "NORMAL",
      "confidence": 0.96,
      "evidence_snippet": "Hemoglobin | 13.5 | g/dL | 12.0 - 16.0"
    }
  ],
  "potential_diseases": ["conditions relevant ONLY to observed findings"],
  "concerns": "Grounded clinical summary citing actual extracted parameter names and values.",
  "exercise_plan": {
    "schedule": [
      {"day": "Mon", "activity": "...", "intensity": "...", "duration": "..."}
    ],
    "plan_overview": {
      "calories_burn": 2000,
      "recommended_days": "5-6 Days",
      "strength_days": "2-3 Days",
      "daily_avg": "30-45 Min"
    },
    "guidelines": ["safety rules grounded in findings"],
    "benefits": ["specific health benefits"]
  },
  "food_plan": {
    "daily_meals": [
      {"day": "Mon", "breakfast": "...", "lunch": "...", "snack": "...", "dinner": "..."}
    ],
    "nutrition_overview": {
      "focus": ["Balanced Nutrition"],
      "guidelines": ["dietary rules grounded in findings"],
      "hydration_glasses": 8
    },
    "recommendations": {
      "foods_to_eat": [{"name": "Spinach", "benefit": "Iron & Folate"}],
      "foods_to_avoid": ["Excessive refined sugar"],
      "nutrition_tip": "Specific actionable tip"
    }
  },
  "doctor_questions": ["4-6 specific questions grounded in actual findings"],
  "next_steps": ["3-5 concrete next steps within 30 days"]
}
"""

AUDIT_SYSTEM_INSTRUCTION = """You are a strict clinical data auditor.
Verify ONLY the ambiguous or flagged parameters listed below against the source medical report.
Check carefully for swapped table columns, misread decimal points, wrong units, or hallucinated numbers.
Return ONLY raw JSON:
{
  "verified_parameters": [
    {
      "name": "exact name matching input item",
      "canonical_name": "normalized name",
      "value": "verified numeric/string value or null",
      "unit": "verified unit or null",
      "reference_range": "verified printed reference range or null",
      "reported_flag": "LOW | HIGH | BORDERLINE | NORMAL | ABNORMAL | null",
      "confidence": 0.95,
      "evidence_snippet": "short verbatim excerpt"
    }
  ]
}
"""


# ─── Helper: Safe JSON Extraction ────────────────────────────────────────────

def _extract_json(raw: str) -> dict:
    """Strip markdown fences and extract the first valid JSON object."""
    text = raw.strip()
    text = re.sub(r'^```(?:json)?\s*', '', text, flags=re.IGNORECASE)
    text = re.sub(r'```\s*$', '', text)
    text = text.strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    start = text.find('{')
    end = text.rfind('}')
    if start != -1 and end != -1 and end > start:
        candidate = text[start:end + 1]
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            pass

    raise ValueError(f"Could not extract valid JSON from AI response. First 300 chars: {text[:300]}")


# ─── Helper: Error Classification ────────────────────────────────────────────

def _is_quota_error(e: Exception) -> bool:
    msg = str(e)
    return "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower()


def _is_auth_error(e: Exception) -> bool:
    msg = str(e)
    return "API_KEY_INVALID" in msg or "403" in msg or "PERMISSION_DENIED" in msg


# ─── Helper: Try Gemini with Model Fallback ──────────────────────────────────

def _call_gemini(
    contents: list,
    system_instruction: str = SYSTEM_INSTRUCTION,
    json_mode: bool = True,
) -> str:
    """
    Try each Flash model in MODELS_TO_TRY and return the first successful response text.
    """
    if not client:
        raise RuntimeError(
            "Gemini client is not initialized. Check HEALTH_AI_API in .env — "
            "get a valid key from https://aistudio.google.com/apikey"
        )

    import time
    last_error = None

    config_kwargs: Dict[str, Any] = {
        "system_instruction": system_instruction,
        "temperature": 0.05,
    }
    if json_mode:
        config_kwargs["response_mime_type"] = "application/json"

    for model_name in MODELS_TO_TRY:
        for attempt in range(1, 4):
            try:
                logger.info(f"[AI] Attempting model: {model_name} (attempt {attempt}/3)")
                response = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(**config_kwargs),
                )
                logger.info(f"[AI] Model {model_name} responded successfully.")
                return response.text

            except Exception as e:
                last_error = e
                err_str = str(e)

                if _is_quota_error(e):
                    logger.error(f"[AI] Quota exhausted on model {model_name}: {err_str}")
                    raise RuntimeError(
                        "429 RESOURCE_EXHAUSTED — AI quota exceeded. "
                        "Please wait a minute before retrying, or check your Gemini API billing."
                    )

                if _is_auth_error(e):
                    logger.error(f"[AI] Authentication error on model {model_name}: {err_str}")
                    raise RuntimeError(
                        "API_KEY_INVALID — Gemini API key rejected. "
                        "Please verify HEALTH_AI_API is a valid key from https://aistudio.google.com/apikey"
                    )

                logger.warning(f"[AI] Model {model_name} attempt {attempt}/3 failed (transient): {err_str}")
                if attempt < 3:
                    time.sleep(attempt)

    raise RuntimeError(f"All Gemini models failed after retries. Last error: {last_error}")


# ─── Multimodal Vision Attachment Helper ─────────────────────────────────────

def _attach_visual_inputs(contents: list, pdf_bytes: Optional[bytes], prompt_prefix: str) -> None:
    """Attach rendered page images (or raw PDF bytes fallback) for multimodal Vision extraction."""
    if not pdf_bytes:
        return
    try:
        from pdf2image import convert_from_bytes
        import config as cfg
        logger.info("[AI] Scanned/low-text PDF detected — attaching page images for vision extraction")
        images = convert_from_bytes(pdf_bytes, dpi=180, poppler_path=cfg.POPPLER_PATH)
        contents.insert(0, prompt_prefix)
        for img in images[:5]:
            contents.append(img)
        logger.info(f"[AI] Attached {min(len(images), 5)} page images for multimodal extraction")
    except Exception as e:
        logger.warning(f"[AI] Could not convert PDF to images ({e}); attaching raw PDF bytes for Vision")
        contents.insert(0, prompt_prefix)
        pdf_part = types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf")
        contents.append(pdf_part)


# ─── Second-Pass Self-Verification / Audit ───────────────────────────────────

def _find_ambiguous_parameters(params: List[dict]) -> List[dict]:
    """Identify parameters that warrant second-pass verification."""
    flagged = []
    for p in params or []:
        if not isinstance(p, dict) or not p.get("name"):
            continue
        try:
            conf = float(p.get("confidence") if p.get("confidence") is not None else 0.85)
        except (TypeError, ValueError):
            conf = 0.7

        num_val, _ = parse_numeric_value(p.get("value"))
        ref_str = p.get("reference_range") or p.get("reference_interval")
        parsed_ref = parse_reference_range(ref_str)

        is_extreme = False
        if num_val is not None and parsed_ref:
            if parsed_ref["kind"] == "interval":
                low, high = parsed_ref["low"], parsed_ref["high"]
                if (high > 0 and num_val > high * 3.0) or (low > 0 and num_val < low * 0.3):
                    is_extreme = True
            elif parsed_ref["kind"] == "upper" and parsed_ref["high"] > 0 and num_val > parsed_ref["high"] * 3.0:
                is_extreme = True

        missing_unit_or_ref = num_val is not None and (not p.get("unit") or not ref_str)
        if conf < 0.75 or is_extreme or missing_unit_or_ref:
            flagged.append(p)
    return flagged


def _audit_ambiguous_parameters(
    result: Dict[str, Any],
    extracted_text: str,
    pdf_bytes: Optional[bytes] = None,
    is_scanned: bool = False,
) -> Dict[str, Any]:
    """
    Run a second-pass audit on low-confidence, missing-unit/range, or extreme values
    so swapped columns or misread decimals are caught without altering verified rows.
    """
    params = result.get("extracted_parameters") or []
    flagged = _find_ambiguous_parameters(params)
    if not flagged:
        return result

    # Skip network audit if client is uninitialized (e.g., mocked _call_gemini unit tests)
    audit_prompt = (
        "Re-verify ONLY these flagged items from the medical report for column alignment, "
        "decimal precision, units, and printed reference ranges:\n"
        f"{json.dumps(flagged[:12], indent=2)}\n\n"
        f"SOURCE REPORT TEXT:\n{extracted_text[:8000]}"
    )
    audit_contents: list = [audit_prompt]
    if is_scanned and pdf_bytes:
        _attach_visual_inputs(audit_contents, pdf_bytes, "Verify flagged rows against these scanned pages:")

    try:
        raw_audit = _call_gemini(audit_contents, system_instruction=AUDIT_SYSTEM_INSTRUCTION)
        audit_data = _extract_json(raw_audit)
        verified_list = audit_data.get("verified_parameters") or []
        if not isinstance(verified_list, list) or not verified_list:
            return result

        by_name = {
            str(item.get("name", "")).strip().lower(): item
            for item in verified_list
            if isinstance(item, dict) and item.get("name")
        }
        updated_params = []
        for orig in params:
            key = str(orig.get("name", "")).strip().lower()
            if key in by_name:
                merged = {**orig, **by_name[key]}
                updated_params.append(merged)
            else:
                updated_params.append(orig)
        result["extracted_parameters"] = updated_params
        result["audit_applied"] = True
        logger.info(f"[AI Audit] Verified {len(by_name)} ambiguous parameter(s).")
    except Exception as exc:
        logger.info(f"[AI Audit] Second-pass audit skipped/unchanged: {exc}")

    return result


# ─── Main AI Analysis ─────────────────────────────────────────────────────────

def _format_clinical_context_block(
    clinical_intake: Optional[dict] = None,
    learned_context: Optional[dict] = None,
) -> str:
    """Format patient-reported serious conditions + learned adaptive schema context for Gemini."""
    blocks = []
    if clinical_intake:
        conds = [c for c in (clinical_intake.get("serious_conditions") or []) if c]
        flags = [f for f in (clinical_intake.get("red_flag_symptoms") or []) if f]
        meds = clinical_intake.get("medications")
        notes = clinical_intake.get("notes")
        blocks.append(
            "PATIENT PRE-ANALYSIS TRIAGE INTAKE (MUST ADAPT SAFETY, EXERCISE & FOOD PLANS TO THIS):\n"
            f"- Reported Serious Conditions: {', '.join(conds) if conds else 'None reported'}\n"
            f"- Reported Acute/Red-Flag Symptoms: {', '.join(flags) if flags else 'None reported'}\n"
            f"- Medications: {meds or 'Not reported'}\n"
            f"- Patient Notes: {notes or 'None'}\n"
            "SAFETY RULE: If acute symptoms (chest pain, shortness of breath, fainting) or heart attack history are reported, prioritize urgent medical/cardiologist clearance and avoid unsafe intense exercise."
        )
    if learned_context and (learned_context.get("prior_report_count") or learned_context.get("latest_known_parameters")):
        prior_params = learned_context.get("latest_known_parameters") or []
        param_lines = [
            f"{p.get('name')}: {p.get('value')} {p.get('unit') or ''} [{p.get('domain')}, {p.get('status')}]"
            for p in prior_params[:15]
        ]
        blocks.append(
            "ADAPTIVE LONGITUDINAL & CROSS-REPORT CONTEXT (previous reports may contain DIFFERENT parameter panels — correlate patterns across domains without assuming missing parameters are normal):\n"
            f"- Prior Reports Count: {learned_context.get('prior_report_count', 0)}\n"
            f"- Prior Problems: {', '.join(learned_context.get('prior_problems') or []) or 'None'}\n"
            f"- Prior Domains Observed: {', '.join(learned_context.get('prior_domains') or []) or 'None'}\n"
            f"- Known Prior Biomarkers:\n  " + "\n  ".join(param_lines)
        )
    return "\n\n".join(blocks)


def analyze_with_ai(
    extracted_text: str,
    patient_fields: Optional[dict] = None,
    pdf_bytes: Optional[bytes] = None,
    is_scanned: bool = False,
    clinical_intake: Optional[dict] = None,
    learned_context: Optional[dict] = None,
) -> dict:
    """
    Analyze any medical report using open-schema Gemini extraction, optional multimodal
    Vision input, second-pass ambiguity audit, and deterministic clinical validation.
    """
    if (not extracted_text or len(extracted_text.strip()) < 30) and not (is_scanned and pdf_bytes):
        raise ValueError(
            "Extracted text is too short to analyze. "
            "The PDF may be empty, image-only (scanned), or corrupted. "
            "Please upload a clear, readable PDF with medical data."
        )

    pf = patient_fields or {}
    report_body = (extracted_text or "").strip()
    extra_context = _format_clinical_context_block(clinical_intake, learned_context)
    verified_block = f"""VERIFIED PATIENT INFORMATION (extracted by regex — DO NOT CHANGE THESE):
- VERIFIED PATIENT NAME: {pf.get('patient_name', {}).get('value', 'Not Found')}
- VERIFIED AGE: {pf.get('age', {}).get('value', 'Not Found')}
- VERIFIED GENDER: {pf.get('gender', {}).get('value', 'Not Found')}
- VERIFIED DOB: {pf.get('dob', {}).get('value', 'Not Found')}
- VERIFIED HOSPITAL: {pf.get('hospital', {}).get('value', 'Not Found')}
- VERIFIED DOCTOR: {pf.get('doctor', {}).get('value', 'Not Found')}
- VERIFIED REPORT DATE: {pf.get('report_date', {}).get('value', 'Not Found')}
- VERIFIED BLOOD GROUP: {pf.get('blood_group', {}).get('value', 'Not Found')}

{extra_context}

MEDICAL REPORT TEXT (extract EVERY clinical parameter/finding present, any panel):
===BEGIN REPORT===
{report_body[:12000]}
===END REPORT===

IMPORTANT: Extract every clinical test, biomarker, vitals metric, or finding visible.
Preserve exact values, units, printed reference ranges, reported flags, confidence (0.0-1.0), and evidence_snippet.
Adapt plans and risk interpretation strictly to the reported serious conditions and the parameters present in THIS report plus prior learned domains.
Return ONLY the raw JSON object.
"""

    logger.info(f"[AI] Preparing open-schema analysis — text length: {len(report_body)} chars | scanned={is_scanned}")
    contents: list = [verified_block]

    if is_scanned and pdf_bytes:
        _attach_visual_inputs(
            contents,
            pdf_bytes,
            "These are scanned medical report pages. Extract ALL visible clinical parameters with exact JSON schema:",
        )

    raw_response = _call_gemini(contents, system_instruction=SYSTEM_INSTRUCTION)
    logger.info(f"[AI] Raw response length: {len(raw_response)} chars")

    try:
        result = _extract_json(raw_response)
    except Exception as e:
        logger.error(f"[AI] JSON parse failed: {e}")
        raise RuntimeError(f"AI returned unparseable response: {e}")

    # Second-pass audit for ambiguous / extreme / low-confidence rows
    result = _audit_ambiguous_parameters(result, report_body, pdf_bytes=pdf_bytes, is_scanned=is_scanned)

    # Safety Override: Force regex-extracted patient demographics
    verified_name = pf.get('patient_name', {}).get('value')
    verified_age = pf.get('age', {}).get('value')
    verified_gender = pf.get('gender', {}).get('value')

    if verified_name and verified_name not in ("Not Found", "N/A", "", None):
        result['patient_name'] = verified_name
    if verified_age and verified_age not in ("Not Found", "N/A", "", None):
        result['patient_age'] = verified_age
    if verified_gender and verified_gender not in ("Not Found", "N/A", "", None):
        result['gender'] = verified_gender

    for field in ('patient_name', 'patient_age', 'gender', 'hospital', 'doctor', 'report_date'):
        val = result.get(field)
        if val in ("Not Found", "N/A", "null", "None", ""):
            result[field] = None

    for list_field in ('extracted_parameters', 'potential_diseases', 'doctor_questions', 'next_steps'):
        if not isinstance(result.get(list_field), list):
            result[list_field] = []

    # Deterministic Clinical & Numeric Verification Layer
    result = validate_and_ground_analysis(
        result,
        extracted_text=report_body,
        is_scanned=is_scanned,
        patient_age=result.get('patient_age'),
        clinical_intake=clinical_intake,
    )
    return result


# ─── Trend Analysis ───────────────────────────────────────────────────────────

def analyze_trend_with_gemini(
    historical_reports: list,
    latest_report: str,
    pdf_bytes: Optional[bytes] = None,
    is_scanned: bool = False,
    clinical_intake: Optional[dict] = None,
    learned_context: Optional[dict] = None,
) -> dict:
    """Compare latest report against historical ones using open-schema extraction + adaptive cross-panel learning."""
    extra_context = _format_clinical_context_block(clinical_intake, learned_context)
    prompt = "Patient's historical report summaries (oldest to newest):\n"
    for i, report in enumerate(historical_reports[-5:]):
        prompt += f"\nReport {i + 1}:\n{str(report)[:1500]}\n"
    if extra_context:
        prompt += f"\n{extra_context}\n"
    prompt += f"\nLATEST REPORT:\n{str(latest_report)[:6000]}\n\n"
    prompt += (
        "Extract ALL clinical parameters present in the LATEST REPORT using the open-schema format. "
        "Note that prior reports may measure DIFFERENT parameters; learn cross-panel patterns across domains as well as trajectories for overlapping markers. "
        "Compare against history to determine Improving vs Worsening, and adapt plans safely to any reported serious conditions. "
        "Cite ONLY observed parameters. Do NOT invent patient data or missing reference ranges."
    )

    contents: list = [prompt]
    if is_scanned and pdf_bytes:
        _attach_visual_inputs(
            contents,
            pdf_bytes,
            "These are scanned pages of the latest medical report. Extract ALL visible parameters:",
        )

    raw = _call_gemini(contents, system_instruction=SYSTEM_INSTRUCTION)
    result = _extract_json(raw)
    result = _audit_ambiguous_parameters(result, latest_report, pdf_bytes=pdf_bytes, is_scanned=is_scanned)

    for list_field in ('extracted_parameters', 'potential_diseases', 'doctor_questions', 'next_steps'):
        if not isinstance(result.get(list_field), list):
            result[list_field] = []

    return validate_and_ground_analysis(
        result,
        extracted_text=latest_report,
        is_scanned=is_scanned,
        patient_age=result.get('patient_age'),
        clinical_intake=clinical_intake,
    )


# ─── Legacy Compatibility Shims ───────────────────────────────────────────────

def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    result = run_extraction_pipeline(pdf_bytes)
    return result["text"]


def analyze_report_with_gemini(extracted_text: str, pdf_bytes: bytes = None) -> dict:
    if pdf_bytes:
        pipeline = run_extraction_pipeline(pdf_bytes)
    else:
        from pdf_extractor import clean_text, extract_patient_fields as _epf
        clean = clean_text(extracted_text)
        pd = _epf(clean)
        pipeline = {
            "text": clean,
            "engine_used": "text_only",
            "is_scanned": False,
            "patient_fields": pd["fields"],
        }

    best_text = pipeline["text"] if pipeline["text"] else extracted_text
    return analyze_with_ai(
        extracted_text=best_text,
        patient_fields=pipeline["patient_fields"],
        pdf_bytes=pdf_bytes if pipeline["is_scanned"] else None,
        is_scanned=pipeline["is_scanned"],
    )


# ─── Embedding and Chunking ───────────────────────────────────────────────────

def chunk_text(text: str, max_size: int = 1000, overlap: int = 200) -> list[str]:
    """Split text into overlapping chunks using character count."""
    if not text:
        return []

    chunks = []
    start = 0
    while start < len(text):
        end = start + max_size
        chunk = text[start:end]
        chunks.append(chunk)
        if end >= len(text):
            break
        start += (max_size - overlap)

    return chunks


def generate_embedding(text: str) -> list[float]:
    """Generate vector embeddings using Gemini's gemini-embedding-2 model."""
    if not client:
        raise RuntimeError("Gemini client is not initialized for embeddings.")

    try:
        response = client.models.embed_content(
            model="gemini-embedding-2",
            contents=text,
        )
        return response.embeddings[0].values
    except Exception as e:
        logger.error(f"[AI] Failed to generate embedding: {e}")
        return []
