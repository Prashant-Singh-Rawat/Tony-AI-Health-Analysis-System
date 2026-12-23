from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Text, JSON, Boolean, LargeBinary
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    name = Column(String)
    google_id = Column(String, unique=True, index=True, nullable=True) # For Gmail verification
    hashed_password = Column(String, nullable=True) # For email/password authentication
    role = Column(String, default="patient", nullable=False) # "patient" | "doctor" | "admin"
    created_at = Column(DateTime, default=datetime.utcnow)

    reports = relationship("Report", back_populates="owner")

class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True) # Enforced in application layer
    timestamp = Column(DateTime, default=datetime.utcnow)
    is_deleted = Column(Boolean, default=False)
    
    # Store the actual text extracted from the PDF or the filename
    pdf_filename = Column(String, nullable=True)
    extracted_text = Column(Text, nullable=True)

    # Patient Demographics (extracted by AI from the report)
    patient_name = Column(String, nullable=True)
    patient_age = Column(String, nullable=True)
    
    # AI Analysis Results
    disease_type = Column(String)    # e.g., "General Health", "Diabetes", "Cardiac"
    risk_score = Column(Float)       # e.g., 0-100
    concerns = Column(Text)
    exercise_plan = Column(Text)
    food_plan = Column(Text)
    overall_status = Column(String)  # e.g., "High Risk", "Improving", "Worsening"

    # Dynamic fields - work for ANY report type (blood test, discharge summary, etc.)
    extracted_parameters = Column(JSON, nullable=True)  # List of parameter dicts
    potential_diseases = Column(JSON, nullable=True)    # List of disease strings
    doctor_questions = Column(JSON, nullable=True)      # List of questions
    next_steps = Column(JSON, nullable=True)            # List of action items

    clinical_intake = Column(JSON, nullable=True)       # Pre-analysis serious condition triage
    learned_patterns = Column(JSON, nullable=True)      # Cross-report adaptive pattern summary

    owner = relationship("User", back_populates="reports")


class PatientRecord(Base):
    """Stores per-person longitudinal summary of current and previous analyses."""
    __tablename__ = "patient_records"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, index=True)
    patient_name = Column(String, nullable=True)
    email = Column(String, nullable=True)
    serious_conditions = Column(JSON, nullable=True)
    total_analyses = Column(Integer, default=0)
    first_analysis_at = Column(DateTime, nullable=True)
    latest_analysis_at = Column(DateTime, nullable=True)
    latest_report_id = Column(Integer, nullable=True)
    previous_report_id = Column(Integer, nullable=True)
    latest_disease_type = Column(String, nullable=True)
    latest_risk_score = Column(Float, nullable=True)
    previous_risk_score = Column(Float, nullable=True)
    risk_delta = Column(Float, nullable=True)
    problems_history = Column(JSON, nullable=True)
    learned_domains = Column(JSON, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow)


class LearnedParameterStat(Base):
    """Tracks parameter schemas discovered across varying patient reports."""
    __tablename__ = "learned_parameter_stats"

    id = Column(Integer, primary_key=True, index=True)
    canonical_key = Column(String, unique=True, index=True)
    domain = Column(String, index=True)
    display_names = Column(JSON, nullable=True)
    units_seen = Column(JSON, nullable=True)
    seen_count = Column(Integer, default=0)
    abnormal_count = Column(Integer, default=0)
    associated_conditions = Column(JSON, nullable=True)
    last_seen_at = Column(DateTime, default=datetime.utcnow)


class AnalyticsExcelExport(Base):
    """Stores generated Excel (.xlsx) analytics workbooks inside the database."""
    __tablename__ = "analytics_exports"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, index=True)
    scope = Column(String, default="clinic")
    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    total_patients = Column(Integer, default=0)
    total_analyses = Column(Integer, default=0)
    summary_json = Column(JSON, nullable=True)
    xlsx_content = Column(LargeBinary, nullable=False)


class Repository(Base):
    __tablename__ = "repositories"

    id = Column(Integer, primary_key=True, index=True)
    url = Column(String, index=True)
    status = Column(String, default="pending") # pending, cloning, indexing, completed, failed
    created_at = Column(DateTime, default=datetime.utcnow)

    documents = relationship("Document", back_populates="repository", cascade="all, delete-orphan")


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    repo_id = Column(Integer, ForeignKey("repositories.id"))
    file_path = Column(String, index=True)
    content = Column(Text)

    repository = relationship("Repository", back_populates="documents")
    chunks = relationship("Chunk", back_populates="document", cascade="all, delete-orphan")


class Chunk(Base):
    __tablename__ = "chunks"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id"))
    chunk_text = Column(Text)
    embedding = Column(JSON, nullable=True) # Storing vector array as JSON for now

    document = relationship("Document", back_populates="chunks")
