<div align="center">
  <img src="https://gssoc.girlscript.tech/logo.png" alt="GSSoC Logo" width="150"/>
  <h1>Heart AI System 🫀</h1>
  <h3><i>Advanced Health Analytics, Predictive Intelligence, & Autonomous Agent Ecosystem</i></h3>
  <p><b>Proudly participating in GirlScript Summer of Code (GSSoC) 2026!</b></p>
  <p>
    <a href="https://gssoc.girlscript.tech/"><img src="https://img.shields.io/badge/GSSoC-2026-F97316?style=for-the-badge&logo=github&logoColor=white" alt="GSSoC 2026"/></a>
    <a href="https://gssoc.girlscript.tech/"><img src="https://img.shields.io/badge/Project_Admin-GSSoC'26-0284C7?style=for-the-badge" alt="Project Admin"/></a>
    <a href="https://gssoc.girlscript.tech/"><img src="https://img.shields.io/badge/AI_Agents-Track-8B5CF6?style=for-the-badge" alt="AI Agents Track"/></a>
    <a href="https://github.com/Prashant-Singh-Rawat/Tony-AI-Health-Analysis-System/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge" alt="License"/></a>
  </p>
</div>

---

## 📋 Table of Contents
1. [Overview](#-overview)
2. [Key Features](#-key-features)
3. [Autonomous AI Agents & MCP Architecture](#-autonomous-ai-agents--mcp-architecture)
4. [n8n Automation Engine](#-n8n-automation-engine)
5. [System Architecture & Workflow](#-system-architecture--workflow)
6. [Tech Stack](#-tech-stack)
7. [Codebase Structure](#-codebase-structure)
8. [Getting Started & Local Setup](#-getting-started--local-setup)
9. [Environment Configuration](#-environment-configuration)
10. [Contributing](#-contributing)
11. [License](#-license)

---

## 🌟 Overview
**Live App:** [heart-ai-system.vercel.app](https://heart-ai-system.vercel.app)

The **Heart AI System** (also known as the *Tony Health Analysis System*) is a state-of-the-art health analysis platform that leverages artificial intelligence, machine learning, autonomous multi-agent orchestration, and serverless automation workflows to analyze clinical reports and provide personalized health assessments. 

Designed for both individuals and healthcare providers, the system features:
- **Open-Schema Generative AI Diagnostics & Vision OCR**: Dynamically extracts every clinical biomarker present in any PDF (without a fixed test list), paired with deterministic reference-range validation and Gemini Vision OCR for scanned documents.
- **Pre-Analysis Serious Condition Triage Gate**: Collects reported serious conditions (e.g., Diabetes, prior Heart Attack, Hypertension, CKD) and urgent red-flag symptoms before generating any diet, exercise, or care recommendations.
- **Adaptive Cross-Report Pattern Learning**: Tracks shared trajectories and correlates multi-domain patterns (e.g., Cardiometabolic, Cardiorenal, Thyroid-Lipid) across prior and current reports even when each visit measures completely different parameters.
- **Patient Records & Database-Saved Excel Analytics (`.xlsx`)**: Tracks per-person check counts, shared condition counts, and current vs. previous risk scores, generating multi-sheet Excel workbooks saved directly in the database (`analytics_exports`).
- **Real-Time Hospital API Connector**: Integrates Google Places API / custom Hospital Directory API (`GOOGLE_PLACES_API_KEY`, `HOSPITAL_LIVE_API_URL`) with OpenStreetMap Overpass live fallback, specialty filtering, and live open status.

---

## ✨ Key Features
- **PDF Report Parser & Analyzer**: Upload clinical PDFs (e.g., blood tests, cardiovascular reports), parse them, and receive structured health profiles.
- **Longitudinal Trend Tracking**: Analyzes the trajectory of health metrics over time (e.g., indicating whether a condition is "Improving" or "Worsening").
- **Personalized Recommendations**: Automatically generates custom diet and exercise plans based on report findings.
- **Autonomous Agent Control**: Trigger diagnostic workflows, fetch files, query databases, or execute browser operations via Serena and the MCP system.
- **Lifecycle Workflows via n8n**: Automation alerts triggering Google Sheets logging, Telegram notifications, and email alerts for high-risk patients.
- **Google OAuth Integration**: Secure user authentication and report history isolation.

---

## 🤖 Autonomous AI Agents & MCP Architecture

The Heart AI System incorporates an advanced **Model Context Protocol (MCP)** registry that bridges large language models (LLMs) with local tools, external resources, and autonomous subagents.

### The Agent Coordinator
An orchestrator (`backend/orchestrator/coordinator.py`) coordinates multi-agent operations. When a complex query is initialized:
1. It registers the user intent.
2. It calls the appropriate LLM provider (Gemini, OpenAI, or Claude).
3. It maps the execution to specialized MCP tools.

### Flagship Agent: Serena
**Serena** (`backend/mcp/providers/serena.py`) is our specialized automation agent. She handles autonomous workflows, linking background task execution to live user notifications. Serena listens for signals from the system and automatically runs triggers depending on the diagnostic values generated.

### Supported MCP Providers
Our registry (`backend/mcp/registry.py`) defines a series of abstraction-first providers:
- **Filesystem Provider**: Safely manages local read/write workspaces for clinical files.
- **Database Provider**: Grants agents queries over SQLite/Postgres schemas.
- **GitHub Provider**: Pulls live changes, checks issue cues, and triggers repository updates.
- **Context7 Provider**: Provides deep, semantic medical term search.
- **Browser Provider**: Orchestrates headless web sessions for real-time validation checks.
- **Serena Provider**: Connects agent decisions to n8n webhook pipelines.

---

## 🔄 n8n Automation Engine

The backend hooks directly into an **n8n** webhook server (`backend/n8n_service.py`), allowing asynchronous processing of patient lifecycle events. The pipeline triggers specific operations depending on computed risk thresholds.

```
Patient uploads PDF
      ↓
Backend analyzes with Gemini AI
      ↓
Report saved to DB
      ↓ (async, non-blocking)
n8n_service.process_report_webhooks()
      ├── /webhook/heart-ai/report-saved   → Google Sheets log
      ├── /webhook/heart-ai/high-risk-alert → Email + Telegram (if risk ≥ 70)
      └── /webhook/heart-ai/doctor-alert   → Doctor Email (if risk ≥ 85)
```

### The 10 Automated Workflows

| # | Webhook Endpoint | Trigger Condition | Actions |
|---|---|---|---|
| 1 | `/webhook/heart-ai/report-saved` | Every new report saved | Logs user metrics to a centralized Google Sheet / Notion |
| 2 | `/webhook/heart-ai/high-risk-alert` | `risk_score >= 70.0` | Sends Email and Telegram alert to patient |
| 3 | `/webhook/heart-ai/doctor-alert` | `risk_score >= 85.0` | Emails a detailed PDF clinical report to the doctor |
| 4 | `/webhook/heart-ai/user-registered` | New account sign-up | Sends a welcome email with onboarding tutorials |
| 5 | `/webhook/heart-ai/medicine-reminder` | n8n Daily Cron Job | Sends daily push notifications and email drug lists |
| 6 | `/webhook/heart-ai/workout-reminder` | Daily at 7:00 AM | Nudges the patient with their custom exercise plans |
| 7 | `/webhook/heart-ai/diet-reminder` | Daily at 8 AM and 1 PM | Provides healthy eating checklists tailored to the patient |
| 8 | `/webhook/heart-ai/weekly-summary` | Every Sunday | Generates a trend digest (risk trajectories) for the user |
| 9 | `/webhook/heart-ai/appointment-reminder` | 24 Hours before visit | Dispatches automated booking confirmation text alerts |
| 10 | `/webhook/heart-ai/emergency-alert` | `risk_score >= 95.0` | Fires immediate Twilio SMS & emergency call cascades |

---

## 🔄 System Architecture & Workflow

### Architectural Flowchart
```mermaid
graph TD
    A[React Frontend] -->|1. Google OAuth| B(FastAPI Backend)
    A -->|2. Upload Medical PDF| B
    B -->|3. Extract Text| C[PDF Parser]
    B -->|4. Query History & Current Report| D[Google Gemini 2.5 Flash]
    D -->|5. Structured JSON Analysis| B
    B -->|6. Save Report & Health Trends| E[(SQLite Database)]
    B -->|7. Return Structured Results| A
    B -->|8. Async Dispatch| H[n8n Webhook Server]
    H -->|Email & Telegram| I[SMTP / Telegram Bot]
    H -->|Database Sync| J[Google Sheets]
```

### Detailed Workflow Steps
1. **Authentication**: Users sign in securely using Google OAuth, matching their identity in the SQL database.
2. **Report Upload**: The patient uploads a medical report in PDF format.
3. **Data Extraction & AI Processing**:
   - PyPDF2 extracts text from the document.
   - The backend retrieves the user's historical reports from the database.
   - If history exists, a comparative prompt is constructed for **Google Gemini 2.5 Flash** to perform trend analysis.
   - Gemini returns a structured JSON payload containing `disease_type`, `risk_score`, `concerns`, `exercise_plan`, `food_plan`, and `overall_status`.
4. **Data Persistence & Automation**:
   - Analysis details are stored in the database for tracking future trends.
   - An asynchronous call to `n8n_service.process_report_webhooks` evaluates the risk metrics and executes webhooks.
5. **Dashboard Rendering**: The user is presented with visual health scores, warnings, and dynamic diet/exercise recommendations.

---

## 🛠️ Tech Stack

### Frontend
- **React (Vite)**: Component-driven UI.
- **Tailwind CSS / Vanilla CSS**: Aesthetic, responsive layouts.
- **Streamlit**: Web dashboard for the offline machine learning model predictor.

### Backend & API Layer
- **FastAPI**: Fast, asynchronous Web API framework.
- **SQLAlchemy & SQLite**: ORM and relational database storage.
- **PyPDF2**: Local text extraction from PDF files.
- **Google Generative AI SDK**: Integrates `gemini-2.5-flash` for advanced report analysis.
- **HTTPX**: Non-blocking client for executing external agent tools and n8n webhooks.

---

## 📂 Codebase Structure
```text
Heart-AI-System/
├── backend/               # FastAPI Backend Service
│   ├── agents/            # Multi-agent logic wrappers
│   │   └── base.py
│   ├── mcp/               # Model Context Protocol layers
│   │   ├── base.py
│   │   ├── registry.py
│   │   └── providers/     # Specialized tools (Serena, Database, Browser)
│   ├── orchestrator/      # Multi-agent workflow coordinators
│   ├── routers/           # Sub-routers (auth, reports, hospitals)
│   ├── ai_service.py      # PDF parsing and Gemini API orchestration
│   ├── database.py        # SQLite Database connection and session management
│   ├── n8n_service.py     # n8n Webhook pipeline integrations
│   ├── main.py            # API routes and Google Auth verification
│   ├── models.py          # SQLAlchemy Models (User, Report)
│   ├── schemas.py         # Pydantic Schemas for validation
│   ├── requirements.txt   # Backend dependency list
│   └── tests/             # API Unit Tests
│
├── frontend/              # React (Vite) Frontend
│   ├── src/
│   │   ├── components/    # Reusable components (e.g., AuthModal)
│   │   ├── pages/         # Dashboard, LandingPage, MedicinePrices
│   │   ├── main.jsx       # App entry point
│   │   └── App.jsx        # Routing and global layout
│   ├── package.json       # Frontend dependencies
│   └── vite.config.js     # Vite builder config
│
├── n8n/                   # Workflow triggers & setups
│   ├── heart-ai-workflows.json
│   └── README.md
│
└── LICENSE                # Open-source license
```

---

## 🚀 Getting Started & Local Setup

### Prerequisites
- Python 3.10+
- Node.js (v18+)
- npm or yarn

---

### Step 1: Clone the Repository
```bash
git clone https://github.com/Prashant-Singh-Rawat/Tony-AI-Health-Analysis-System.git
cd Heart-AI-System
```

---

### Step 2: Backend Setup
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create a virtual environment and activate it:
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Run the FastAPI development server:
   ```bash
   uvicorn main:app --reload
   ```
   The backend will run on `http://127.0.0.1:8000`.

---

### Step 3: Frontend Setup
1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install the frontend dependencies:
   ```bash
   npm install
   ```
3. Launch the Vite dev server:
   ```bash
   npm run dev
   ```
   The frontend will run on `http://localhost:5173`.

---

### Step 4: Start n8n locally
To enable lifecycle workflows, spin up your n8n workspace:
```bash
npx n8n
```
1. Import `n8n/heart-ai-workflows.json` into n8n.
2. Complete credential configuration for Gmail (SMTP), Telegram, or Twilio.
3. Toggle workflows to **Active**.

---

## 🔑 Environment Configuration

Create a `.env` file in the `backend/` directory to store your API keys and secrets securely:

```env
HEALTH_AI_API=your_google_gemini_api_key

# ─── Real-Time Hospital API Configuration ─────────────────────────────────────
GOOGLE_PLACES_API_KEY=your_google_places_api_key
HOSPITAL_LIVE_API_URL=
HOSPITAL_LIVE_API_KEY=

# ─── n8n Webhook Configuration ───────────────────────────────────────────────
N8N_BASE_URL=http://localhost:5678
N8N_HIGH_RISK_WEBHOOK=http://localhost:5678/webhook/heart-ai/high-risk-alert
N8N_REPORT_SAVED_WEBHOOK=http://localhost:5678/webhook/heart-ai/report-saved
N8N_DOCTOR_ALERT_WEBHOOK=http://localhost:5678/webhook/heart-ai/doctor-alert

# Risk thresholds
HIGH_RISK_THRESHOLD=70.0
CRITICAL_RISK_THRESHOLD=85.0
DOCTOR_EMAIL=doctor@hospital.com
```

> [!IMPORTANT]
> Never commit your `.env` file containing sensitive keys to GitHub. It is ignored by default in the `.gitignore` settings.

---

## 🤝 Contributing
This project is open-source and proudly participates in **GirlScript Summer of Code (GSSoC) 2026**!

We highly encourage:
- Custom n8n workflow additions (Notion integrations, Slack triggers).
- Multi-agent enhancements for Serena or specialized MCP tool definitions.
- Additional medical PDF parser support.
- Enhancements to the ML model and dashboard UX.

Please check our [CONTRIBUTING.md](CONTRIBUTING.md) for structural guidelines on branches, code format, and how to create a Pull Request.

---

## 📜 License
This project is licensed under the MIT License. Feel free to copy, modify, and distribute code as allowed.
