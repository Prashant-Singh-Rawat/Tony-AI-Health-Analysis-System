import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import engine
import models
from routers import auth, reports, hospitals, medicines, repositories, analytics

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create the database tables
models.Base.metadata.create_all(bind=engine)

# Auto-migrate existing tables per-column in isolated transactions (PostgreSQL-safe)
import os
from sqlalchemy import inspect, text


def _ensure_table_columns(table_name: str, columns: list[tuple[str, str]]) -> None:
    try:
        existing_cols = {col["name"] for col in inspect(engine).get_columns(table_name)}
    except Exception as exc:
        logger.warning(f"Could not inspect table '{table_name}': {exc}")
        return

    dialect = engine.dialect.name
    for col_name, col_type in columns:
        if col_name in existing_cols:
            continue
        stmt = (
            f"ALTER TABLE {table_name} ADD COLUMN IF NOT EXISTS {col_name} {col_type}"
            if dialect == "postgresql"
            else f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_type}"
        )
        try:
            with engine.begin() as conn:
                conn.execute(text(stmt))
            logger.info(f"Added missing column '{table_name}.{col_name}'")
        except Exception as exc:
            msg = str(exc).lower()
            if "already exists" not in msg and "duplicate column" not in msg:
                logger.warning(f"Migration warning for {table_name}.{col_name}: {exc}")


_ensure_table_columns(
    "reports",
    [
        ("is_deleted", "BOOLEAN DEFAULT FALSE"),
        ("pdf_filename", "VARCHAR"),
        ("extracted_text", "TEXT"),
        ("patient_name", "VARCHAR"),
        ("patient_age", "VARCHAR"),
        ("extracted_parameters", "JSON"),
        ("potential_diseases", "JSON"),
        ("doctor_questions", "JSON"),
        ("next_steps", "JSON"),
        ("clinical_intake", "JSON"),
        ("learned_patterns", "JSON"),
    ],
)

_ensure_table_columns(
    "users",
    [
        ("google_id", "VARCHAR"),
        ("hashed_password", "VARCHAR"),
        ("role", "VARCHAR DEFAULT 'patient'"),
    ],
)

app = FastAPI(title="Tony Health Analysis API")

import re

# Setup CORS for the React Frontend
allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5176",
    "http://127.0.0.1:5176",
    "https://prashant-singh-rawat.github.io",
    "https://heart-ai-system.vercel.app",
]
ALLOWED_ORIGIN_REGEX = r"^https://heart-ai-system(-[a-z0-9-]+)?\.vercel\.app$"
origins_env = os.environ.get("ALLOWED_ORIGINS")
if origins_env:
    allowed_origins.extend([o.strip() for o in origins_env.split(",") if o.strip()])

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=ALLOWED_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi.responses import JSONResponse
from fastapi import Request

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"[GlobalError] Unhandled exception occurred: {exc}", exc_info=True)
    
    # Manually append CORS headers to the 500 response
    origin = request.headers.get("origin")
    headers = {}
    if origin and (origin in allowed_origins or re.match(ALLOWED_ORIGIN_REGEX, origin)):
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
        
    return JSONResponse(
        status_code=500,
        content={"detail": f"An internal server error occurred: {str(exc)}"},
        headers=headers
    )

# Register sub-routers
app.include_router(auth.router)
app.include_router(reports.router)
app.include_router(hospitals.router)
app.include_router(medicines.router)
app.include_router(repositories.router, prefix="/api")
app.include_router(analytics.router)

@app.get("/")
def read_root():
    return {"message": "Welcome to Tony Health Analysis API"}

@app.get("/health")
def health_check():
    return {"status": "ok"}
