from pydantic import BaseModel, Field
from typing import Any, List, Optional, Union
from datetime import datetime

class GoogleAuth(BaseModel):
    token: str

class LocationRequest(BaseModel):
    latitude: float
    longitude: float
    radius_km: float = Field(default=10.0, ge=1.0, le=50.0)
    specialty: Optional[str] = None
    api_key: Optional[str] = None


class ClinicalIntake(BaseModel):
    serious_conditions: List[str] = Field(default_factory=list)
    red_flag_symptoms: List[str] = Field(default_factory=list)
    medications: Optional[str] = None
    allergies: Optional[str] = None
    notes: Optional[str] = None
    confirmed_no_conditions: bool = False

class UserBase(BaseModel):
    email: str
    name: str

class UserCreate(UserBase):
    google_id: str

class UserRegister(UserBase):
    password: str

class UserLogin(BaseModel):
    email: str
    password: str

class User(UserBase):
    id: int
    role: str = "patient"
    is_doctor: bool = False
    created_at: datetime

    class Config:
        from_attributes = True

class UserWithToken(User):
    token: str

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None

class ExtractedParameter(BaseModel):
    """Dynamic open-schema representation for any extracted medical parameter or finding."""
    name: str
    canonical_name: Optional[str] = None
    value: Optional[Union[float, int, str]] = None
    unit: Optional[str] = None
    reference_range: Optional[str] = None
    reference_interval: Optional[str] = None
    reported_flag: Optional[str] = None
    computed_status: str = "unknown"
    status: str = "unknown"
    flag_discrepancy: Optional[str] = None
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    evidence_snippet: Optional[str] = None


class ReportBase(BaseModel):
    pdf_filename: Optional[str] = None
    extracted_text: Optional[str] = None
    patient_name: Optional[str] = None
    patient_age: Optional[str] = None
    disease_type: Optional[str] = None
    risk_score: Optional[float] = 0.0
    concerns: Optional[str] = None
    exercise_plan: Optional[str] = None
    food_plan: Optional[str] = None
    overall_status: Optional[str] = None
    extracted_parameters: Optional[List[Any]] = None
    potential_diseases: Optional[list] = None
    doctor_questions: Optional[list] = None
    next_steps: Optional[list] = None
    missing_or_unclear_items: Optional[List[str]] = None
    validation_summary: Optional[dict] = None
    tabular_model_signal: Optional[dict] = None
    clinical_intake: Optional[dict] = None
    learned_patterns: Optional[dict] = None
    triage_alert: Optional[dict] = None


class ReportCreate(ReportBase):
    pass

class Report(ReportBase):
    id: int
    user_id: Optional[int] = None
    timestamp: datetime

    class Config:
        from_attributes = True

class RepositoryBase(BaseModel):
    url: str

class RepositoryCreate(RepositoryBase):
    pass

class RepositoryResponse(RepositoryBase):
    id: int
    status: str
    created_at: datetime

    class Config:
        from_attributes = True
