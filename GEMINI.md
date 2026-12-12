# Heart AI System (Tony Health Analysis System)

This file provides project context and working conventions so Gemini AI can immediately understand and work effectively in this repository.

## Project Overview

**Heart AI System** (also referred to in code and configs as **Tony Health Analysis System**) is a full-stack AI health analytics platform that parses uploaded medical reports (PDFs/scanned documents), extracts clinical biomarkers and patient metadata using Google Gemini, computes health risk scores and longitudinal trends, generates personalized diet/exercise plans and doctor questions, and triggers automated patient/doctor alerts via n8n webhooks.

- **Backend**: FastAPI + SQLAlchemy (SQLite in dev, PostgreSQL in production) + Google GenAI SDK (`google-genai`)
- **Frontend**: React 19 + Vite + Tailwind CSS v4 + React Router (`HashRouter`) + Recharts + Google OAuth (`@react-oauth/google`)
- **Automation**: n8n webhook pipelines (`backend/n8n_service.py`, `n8n/heart-ai-workflows.json`)
- **Deployment**: Backend on Render (`render.yaml`), Frontend on GitHub Pages via `.github/workflows/ci.yml`

---

## Repository Structure

```text
Heart-AI-System/
├── backend/
│   ├── main.py                  # FastAPI app init, auto-migrations, CORS, router registration
│   ├── config.py                # Env vars, JWT settings, Gemini key, n8n webhooks & thresholds
│   ├── database.py              # SQLAlchemy engine & session (SQLite dev / PostgreSQL prod)
│   ├── deps.py                  # Auth dependencies (e.g., get_current_user)
│   ├── models.py                # ORM models: User, Report, Repository, Document, Chunk
│   ├── schemas.py               # Pydantic request/response schemas
│   ├── pdf_extractor.py         # Multi-stage PDF extraction (pdfplumber -> PyMuPDF -> PyPDF2 + regex)
│   ├── ai_service.py            # Gemini analysis, Vision OCR fallback, trend comparison, embeddings
│   ├── n8n_service.py           # Async webhook dispatcher for n8n workflows
│   ├── routers/
│   │   ├── auth.py              # /auth/register, /auth/login, /auth/google
│   │   ├── reports.py           # /upload_report, /reports, /reports/{id}, /users/{id}/reports
│   │   ├── hospitals.py         # /nearby-hospitals
│   │   ├── medicines.py         # /api/medicines/recommendations
│   │   └── repositories.py      # /api/repositories/ingest, /api/repositories/{repo_id}
│   ├── agents/                  # Base agent abstractions (base.py)
│   ├── orchestrator/            # Multi-agent coordinator (coordinator.py)
│   ├── mcp/                     # Model Context Protocol registry & providers (Serena, DB, Browser, GitHub, etc.)
│   ├── memory/                  # Chat memory utilities (chat_memory.py)
│   ├── prompts/                 # Agent prompt templates
│   ├── tools/                   # Tool registry for agents
│   ├── workflows/               # Backend report analysis workflow helpers
│   ├── tests/                   # pytest suite (conftest.py, test_main.py)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # HashRouter routes, ShellWrapper, prod VITE_API_URL check
│   │   ├── main.jsx             # App entry point
│   │   ├── contexts/            # AuthContext, ThemeContext
│   │   ├── layouts/             # Shell, Sidebar, TopNav, CommandPalette
│   │   ├── pages/               # LandingPage, Login, Dashboard, Analysis, Report, Chat,
│   │   │                        # HospitalFinder, MedicinePrices, Services, WorkoutTracker, PatientCorner
│   │   ├── components/          # Shared UI (AuthModal, ProtectedRoute, analysis/, medicine/, pdf/, landing/)
│   │   ├── hooks/               # Custom hooks (useLocation, useMedicineSearch, useDeliveryTracking, etc.)
│   │   ├── services/            # api.js (Axios client), healthNewsService.js, pharmacy/
│   │   └── tests/               # Vitest setup and App.test.jsx
│   ├── package.json
│   └── vite.config.js           # base: '/Tony-AI-Health-Analysis-System/'
├── n8n/                         # n8n workflow JSON and documentation
├── docs/                        # Architecture, API, database, UI redesign, and n8n docs
├── .github/workflows/ci.yml     # CI (flake8 + pytest, npm ci) & GitHub Pages deployment
├── render.yaml                  # Render backend service config
├── ecosystem.config.cjs         # PM2 process config for local frontend + backend
├── start-servers.bat            # Windows launcher for frontend (:5173) and backend (:8001)
└── start-backend.bat            # Windows launcher for backend (:8001)
```

---

## Architecture & Key Pipelines

### 1. Medical Report Ingestion & AI Analysis
1. `POST /upload_report` in `backend/routers/reports.py` receives the uploaded PDF.
2. `backend/pdf_extractor.py` runs `run_extraction_pipeline`:
   - Stage 1: Extracts text via `pdfplumber` -> `PyMuPDF` -> `PyPDF2`.
   - Stage 2: Cleans whitespace and PDF artifacts.
   - Stage 3: Extracts demographics (patient name, age, gender, hospital, doctor, date, blood group) via regex with confidence scoring.
   - If extracted text has fewer than `150` meaningful characters, marks the PDF as scanned (`is_scanned=True`).
3. `backend/ai_service.py` calls Google Gemini (`google-genai` SDK using `MODELS_TO_TRY = ["models/gemini-2.5-flash", "models/gemini-2.0-flash"]`, with Vision fallback for scanned PDFs) to produce structured JSON:
   - `disease_type`, `risk_score` (0–100), `overall_status`, `extracted_parameters`, `potential_diseases`, `concerns`, `exercise_plan`, `food_plan`, `doctor_questions`, `next_steps`.
   - Historical reports for the user are also compared for longitudinal trend analysis (`analyze_trend_with_gemini`).
4. Results are stored in the `reports` table (`backend/models.py`), and `backend/n8n_service.py` dispatches async webhooks based on risk thresholds (`HIGH_RISK_THRESHOLD=70.0`, `CRITICAL_RISK_THRESHOLD=85.0`).

### 2. Authentication & Database
- **ORM Models** (`backend/models.py`): `User`, `Report` (with soft delete `is_deleted`), plus `Repository`, `Document`, `Chunk` for code ingestion/embeddings (`gemini-embedding-2` in `ai_service.py`).
- **Auth** (`backend/routers/auth.py`, `backend/config.py`): JWT (`HS256`, 7-day expiry) for email/password login and Google OAuth (`/auth/google`).
- **Startup Migrations** (`backend/main.py`): Runs `Base.metadata.create_all` and `ALTER TABLE` column checks at startup.

### 3. Multi-Agent & MCP Layer
- `backend/orchestrator/coordinator.py` defines `AgentCoordinator` (e.g., `AnonymizerAgent`, `AnalysisAgent`).
- `backend/mcp/registry.py` provides `MCPRegistry` wrapping MCP providers (`filesystem`, `github`, `context7`, `serena`, `browser`, `database`) and LLM providers (`gemini`, `openai`, `claude`).

### 4. Frontend Routing & API Client
- `frontend/src/App.jsx` uses `HashRouter` with public routes (`/`, `/login`) and `ProtectedRoute`-wrapped dashboard routes (`/dashboard`, `/chat`, `/analysis`, `/report/:id`, `/hospitals`, `/medicines`, `/services`, `/workout`, `/patient-corner`).
- In production builds (`import.meta.env.PROD`), `App.jsx` blocks rendering with `ConfigErrorScreen` if `VITE_API_URL` is not set.
- `frontend/src/services/api.js` configures Axios with `timeout: 120000`, automatic single retry on safe methods (`GET`, `HEAD`, `OPTIONS`), and defaults to `http://localhost:8001` in development.

---

## Local Development & Commands

- **Local Backend URL**: `http://localhost:8001` (or `http://127.0.0.1:8001`)
- **Local Frontend URL**: `http://localhost:5173/Tony-AI-Health-Analysis-System/`

### Backend
```bash
cd backend
# Activate venv (Windows): .venv\Scripts\activate
uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Tests & Linting (matches `.github/workflows/ci.yml`)
- **Backend tests**: `cd backend && pytest` (uses in-memory SQLite + mocked auth/AI in `tests/conftest.py` and `tests/test_main.py`)
- **Backend lint**: `cd backend && flake8 . --count --select=E9,F63,F7,F82 --show-source --statistics`
- **Frontend build / lint**: `cd frontend && npm run build` and `npm run lint`

---

## Environment Variables (`backend/.env` / `frontend/.env`)

- **Backend** (see `backend/.env.example`):
  - `HEALTH_AI_API`: Google Gemini API key (required for AI analysis & embeddings)
  - `DATABASE_URL`: Defaults to `sqlite:///./tonyhealth.db` (Render uses PostgreSQL; `database.py` normalizes `postgres://` -> `postgresql://`)
  - `JWT_SECRET_KEY`: Secret for signing JWTs
  - `ALLOWED_ORIGINS`: Comma-separated extra CORS origins
  - `POPPLER_PATH`: Optional path for `pdf2image` on Windows
  - `N8N_BASE_URL`, `HIGH_RISK_THRESHOLD`, `CRITICAL_RISK_THRESHOLD`, `DOCTOR_EMAIL`
- **Frontend**:
  - `VITE_API_URL`: Backend base URL (required in production builds)
  - `VITE_GOOGLE_CLIENT_ID`: Google OAuth client ID

---

## Project Rules & Conventions for AI Assistants

1. **Never fabricate clinical/patient data**: Both `pdf_extractor.py` and `ai_service.py` strictly forbid inventing patient demographics or lab values—preserve this invariant in any prompt, parser, or schema edits.
2. **Respect Flash-only Gemini model priority**: `ai_service.py` intentionally restricts `MODELS_TO_TRY` to Flash models (`models/gemini-2.5-flash`, `models/gemini-2.0-flash`) for free-tier quota management. Do not switch to Pro models unless explicitly asked.
3. **Keep dev ports aligned**: Local scripts (`start-backend.bat`, `start-servers.bat`) and `frontend/src/services/api.js` expect the local backend on port `8001` and frontend on `5173`.
4. **Do not commit secrets**: Never hardcode or commit `backend/.env` or real API keys.
5. **Check existing tests**: Run `pytest` in `backend/` and `npm run lint` / `npm run build` in `frontend/` after making code changes.
