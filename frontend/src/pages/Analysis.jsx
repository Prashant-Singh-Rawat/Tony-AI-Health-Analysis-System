import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User, Calendar, AlertTriangle, CheckCircle2,
  ExternalLink, ChevronRight, Info, Search, LogIn,
  FlaskConical, Heart, ShieldCheck, Utensils, Dumbbell,
  MessageSquare, ArrowRight, HelpCircle, Layers, FileText,
  AlertCircle, XCircle, Upload
} from 'lucide-react';
import { motion } from 'framer-motion';
import apiService from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import ReportUpload from '../components/analysis/ReportUpload';
import AnalysisLoader from '../components/analysis/AnalysisLoader';
import ClinicalTriageStep from '../components/analysis/ClinicalTriageStep';
import { isClinicalTriageComplete } from '../utils/clinicalTriage';
import AtriumEditorialBand from '../components/editorial/AtriumEditorialBand';
import MedicalCrashAnimation from '../components/common/MedicalCrashAnimation';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const getUser = () => {
  try { return JSON.parse(localStorage.getItem('tony_health_user')); }
  catch { return null; }
};

const getRiskMeta = (score) => {
  if (score >= 85) return { label: 'Critical Risk',  color: '#ef4444', bg: 'bg-red-500/10',    border: 'border-red-300',    text: 'text-red-600',    dot: 'bg-red-500' };
  if (score >= 70) return { label: 'High Risk',      color: '#f97316', bg: 'bg-orange-500/10', border: 'border-orange-300', text: 'text-orange-600', dot: 'bg-orange-500' };
  if (score >= 40) return { label: 'Moderate Risk',  color: '#f59e0b', bg: 'bg-amber-500/10',  border: 'border-amber-300',  text: 'text-amber-600',  dot: 'bg-amber-500' };
  return               { label: 'Low Risk',          color: '#10b981', bg: 'bg-emerald-500/10',border: 'border-emerald-300',text: 'text-emerald-600',dot: 'bg-emerald-500' };
};

const getParamStyle = (status) => {
  const s = (status || 'unknown').toLowerCase();
  if (s === 'high' || s === 'out_of_range') return { bg: 'bg-red-50 dark:bg-red-950/20', badge: 'bg-red-500 text-white', border: 'border-l-4 border-l-red-400', icon: '↑', iconColor: 'text-red-500' };
  if (s === 'low')                          return { bg: 'bg-blue-50 dark:bg-blue-950/20', badge: 'bg-blue-500 text-white', border: 'border-l-4 border-l-blue-400', icon: '↓', iconColor: 'text-blue-500' };
  if (s === 'abnormal' || s === 'borderline') return { bg: 'bg-orange-50 dark:bg-orange-950/20', badge: 'bg-orange-500 text-white', border: 'border-l-4 border-l-orange-400', icon: '!', iconColor: 'text-orange-500' };
  if (s === 'unknown')                      return { bg: 'bg-slate-50 dark:bg-slate-900/50', badge: 'bg-slate-500 text-white', border: 'border-l-4 border-l-slate-400', icon: '?', iconColor: 'text-slate-500' };
  return                                           { bg: 'bg-green-50 dark:bg-green-950/20', badge: 'bg-emerald-500 text-white', border: 'border-l-4 border-l-emerald-400', icon: '✓', iconColor: 'text-emerald-500' };
};

// Animated score gauge arc
function ScoreGauge({ score = 0, size = 140 }) {
  const risk = getRiskMeta(score);
  const radius = 52;
  const circumference = Math.PI * radius;
  const filled = (score / 100) * circumference;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={size} height={size / 1.6} viewBox="0 0 120 72">
        <defs>
          <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#ef4444" />
          </linearGradient>
        </defs>
        {/* Track */}
        <path d="M 10 66 A 52 52 0 0 1 110 66"
          fill="none" stroke="#e2e8f0" strokeWidth="10" strokeLinecap="round" />
        {/* Fill */}
        <path d="M 10 66 A 52 52 0 0 1 110 66"
          fill="none"
          stroke="url(#gaugeGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          style={{ transition: 'stroke-dasharray 1s ease-out' }}
        />
        {/* Score text */}
        <text x="60" y="60" textAnchor="middle" fontSize="20" fontWeight="800" fill={risk.color}>
          {Math.round(score)}
        </text>
        <text x="60" y="72" textAnchor="middle" fontSize="8" fill="#94a3b8" fontWeight="600">
          / 100
        </text>
      </svg>
      <span className={`text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full ${risk.bg} ${risk.text}`}>
        {risk.label}
      </span>
    </div>
  );
}

// Parameter Row
function ParamRow({ param, index }) {
  const effectiveStatus = param.computed_status && param.computed_status !== 'unknown'
    ? param.computed_status
    : (param.status || 'unknown');
  const style = getParamStyle(effectiveStatus);
  const printedRef = param.reference_range || param.reference_interval || '—';
  const confPct = typeof param.confidence === 'number' ? Math.round(param.confidence * 100) : null;
  const showCanonical = param.canonical_name && param.canonical_name.toLowerCase() !== (param.name || '').toLowerCase();

  return (
    <motion.tr
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: Math.min(index * 0.02, 0.3) }}
      className={`${style.bg} ${style.border} hover:brightness-95 transition-all`}
    >
      <td className="px-4 py-3 text-sm align-top">
        <div className="font-bold text-slate-800 dark:text-slate-200">{param.name}</div>
        {showCanonical && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Canonical: {param.canonical_name}</div>
        )}
        {param.evidence_snippet && (
          <div className="text-[10px] text-slate-400 mt-1 font-mono line-clamp-2" title={param.evidence_snippet}>
            “{param.evidence_snippet}”
          </div>
        )}
      </td>
      <td className="px-4 py-3 text-sm align-top whitespace-nowrap">
        <span className="font-black text-slate-900 dark:text-white">{param.value ?? '—'}</span>
        {param.unit && <span className="text-slate-500 dark:text-slate-400 ml-1 text-xs">{param.unit}</span>}
        {param.reported_flag && (
          <div className="text-[10px] font-bold uppercase text-slate-500 mt-0.5">
            Printed flag: {param.reported_flag}
          </div>
        )}
      </td>
      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 font-medium align-top">
        <div>{printedRef}</div>
        {confPct !== null && (
          <div className="text-[10px] text-slate-400 mt-1">
            Conf: <span className="font-bold">{confPct}%</span>
          </div>
        )}
      </td>
      <td className="px-4 py-3 text-center align-top">
        <span className={`inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full uppercase ${style.badge}`}>
          <span>{style.icon}</span>
          {effectiveStatus}
        </span>
        {param.flag_discrepancy && (
          <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-1 max-w-[170px] mx-auto leading-tight">
            {param.flag_discrepancy}
          </p>
        )}
      </td>
    </motion.tr>
  );
}

// Section card wrapper (Mosaic Glass Surface)
function Section({ title, icon: Icon, iconColor = 'text-indigo-500', children, className = '' }) {
  return (
    <div className={`themed-card mosaic-glass-card rounded-2xl overflow-hidden ${className}`}>
      <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-border-subtle">
        <Icon className={`w-4.5 h-4.5 ${iconColor}`} />
        <h3 className="font-display-serif font-semibold text-text-main text-base">{title}</h3>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

// Plan list item
function PlanItem({ text, index }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center text-[10px] font-black text-indigo-600 dark:text-indigo-400 flex-shrink-0">
        {index + 1}
      </span>
      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{text}</p>
    </div>
  );
}

// ─── Results View ─────────────────────────────────────────────────────────────
function AnalysisResults({ report, onReset }) {
  const [paramFilter, setParamFilter] = useState('all');
  const [paramSearch, setParamSearch] = useState('');

  const risk = getRiskMeta(report.risk_score ?? 0);
  const params = useMemo(() => report.extracted_parameters ?? [], [report.extracted_parameters]);
  const abnormalParams = params.filter((p) => {
    const s = (p.status || 'unknown').toLowerCase();
    return s !== 'normal' && s !== 'unknown';
  });
  const normalParams = params.filter((p) => (p.status || '').toLowerCase() === 'normal');
  const unclearParams = params.filter((p) => (p.status || 'unknown').toLowerCase() === 'unknown' || !!p.flag_discrepancy);
  const doctorQuestions = report.doctor_questions || [];
  const nextSteps = report.next_steps || [];
  const missingOrUnclear = report.missing_or_unclear_items || [];
  const validationSummary = report.validation_summary || null;
  const tabularSignal = report.tabular_model_signal || null;

  const filteredParams = useMemo(() => {
    let base = params;
    if (paramFilter === 'abnormal') {
      base = params.filter((p) => {
        const s = (p.status || 'unknown').toLowerCase();
        return s !== 'normal' && s !== 'unknown';
      });
    } else if (paramFilter === 'normal') {
      base = params.filter((p) => (p.status || '').toLowerCase() === 'normal');
    } else if (paramFilter === 'unclear') {
      base = params.filter((p) => (p.status || 'unknown').toLowerCase() === 'unknown' || !!p.flag_discrepancy);
    }

    const q = paramSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.canonical_name || '').toLowerCase().includes(q) ||
      (p.evidence_snippet || '').toLowerCase().includes(q)
    );
  }, [params, paramFilter, paramSearch]);

  // Parse plan text or JSON string into readable bullet points
  const parsePlan = (raw) => {
    if (!raw) return [];
    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(raw);
        const items = [];
        if (Array.isArray(parsed.guidelines)) items.push(...parsed.guidelines);
        if (Array.isArray(parsed.schedule)) {
          parsed.schedule.slice(0, 5).forEach((s) => {
            if (s?.day && s?.activity) items.push(`${s.day}: ${s.activity} (${s.duration || s.intensity || ''})`);
          });
        }
        if (parsed.nutrition_overview?.guidelines) items.push(...parsed.nutrition_overview.guidelines);
        if (parsed.recommendations?.nutrition_tip) items.push(parsed.recommendations.nutrition_tip);
        if (Array.isArray(parsed.recommendations?.foods_to_eat)) {
          const foods = parsed.recommendations.foods_to_eat.map((f) => f.name).filter(Boolean).join(', ');
          if (foods) items.push(`Prioritize: ${foods}`);
        }
        if (items.length > 0) return items;
      } catch {
        // fall through to text split
      }
    }
    return String(raw).split(/\n|•|\d+\.\s/).map(s => s.trim()).filter(s => s.length > 5);
  };

  return (
    <div className="min-h-screen bg-bg-base pb-12">
      {/* ─── Breadcrumb ───────────────────────────────────────────────── */}
      <div className="themed-surface halden-editorial-header border-x-0 border-t-0 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-text-muted">
            <Link to="/" className="hover:text-indigo-600 transition-colors font-medium">Home</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <button onClick={onReset} className="hover:text-indigo-600 transition-colors font-medium cursor-pointer">Analysis</button>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-text-main font-semibold">Clinical Intelligence Report</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onReset}
              className="flex items-center gap-1.5 text-xs font-semibold text-text-main bg-bg-surface hover:bg-bg-surface-hover px-3.5 py-1.5 rounded-xl border border-border-subtle transition-all cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> New Report
            </button>
            {report.id && (
              <Link
                to={`/report/${report.id}`}
                className="flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 rounded-xl transition-all"
              >
                Full Report <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* ─── Halden Port Executive Clinical Header ───────────────────── */}
        <div className="themed-surface halden-editorial-header rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 font-metric-urban text-[10px] font-extrabold uppercase tracking-[0.18em] opacity-75">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              EXECUTIVE CLINICAL INTELLIGENCE · VERIFIED EXTRACTION
            </div>
            <h1 className="font-display-serif text-2xl sm:text-3xl font-semibold tracking-tight">
              {report.disease_type || 'Comprehensive Health Analysis'}
            </h1>
            <p className="text-xs sm:text-sm opacity-75 leading-relaxed">
              {report.pdf_filename ? `Source: ${report.pdf_filename} · ` : ''}
              {params.length} biomarker(s) parsed and checked against printed clinical intervals.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {report.patient_name && (
              <span className="themed-card mosaic-glass-card px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 opacity-70" /> {report.patient_name}
              </span>
            )}
            {report.patient_age && (
              <span className="themed-card mosaic-glass-card px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 opacity-70" /> {report.patient_age}
              </span>
            )}
          </div>
        </div>

        {/* ─── Mosaic Glass Bento KPI Row ──────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-2 lg:grid-cols-5 gap-4"
        >
          {/* Health Score Gauge */}
          <div className="col-span-2 lg:col-span-1 themed-card mosaic-glass-card rounded-2xl p-5 flex flex-col items-center justify-center gap-2">
            <p className="font-metric-urban text-[10px] font-black uppercase tracking-widest text-text-muted">Health Index</p>
            <ScoreGauge score={report.risk_score ?? 0} />
          </div>

          {/* Report Type */}
          <div className="themed-card mosaic-glass-card rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 flex items-center justify-center">
              <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <p className="font-metric-urban text-[10px] font-black uppercase tracking-widest text-text-muted mb-1">Report Type</p>
              <p className="font-extrabold text-text-main text-sm leading-tight">{report.disease_type || 'General Health'}</p>
              <div className="flex items-center gap-1.5 mt-1.5">
                <span className={`w-2 h-2 rounded-full ${risk.dot}`} />
                <span className={`text-xs font-bold ${risk.text}`}>{report.overall_status || risk.label}</span>
              </div>
            </div>
          </div>

          {/* Abnormal Findings */}
          <div className={`themed-card mosaic-glass-card rounded-2xl p-5 flex flex-col justify-between gap-3 ${abnormalParams.length > 0 ? 'border-rose-500/35' : ''}`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${abnormalParams.length > 0 ? 'bg-rose-500/15' : 'bg-slate-200/60 dark:bg-slate-800'}`}>
              <XCircle className={`w-5 h-5 ${abnormalParams.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`} />
            </div>
            <div>
              <p className="font-metric-urban text-[10px] font-black uppercase tracking-widest text-text-muted mb-1">Abnormal</p>
              <p className={`font-metric-urban font-black text-4xl ${abnormalParams.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-text-muted'}`}>{abnormalParams.length}</p>
              <p className="text-xs text-text-muted mt-0.5">findings</p>
            </div>
          </div>

          {/* Normal Findings */}
          <div className="themed-card mosaic-glass-card rounded-2xl border-emerald-500/30 p-5 flex flex-col justify-between gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="font-metric-urban text-[10px] font-black uppercase tracking-widest text-text-muted mb-1">Normal</p>
              <p className="font-metric-urban font-black text-4xl text-emerald-600 dark:text-emerald-400">{normalParams.length}</p>
              <p className="text-xs text-text-muted mt-0.5">findings</p>
            </div>
          </div>

          {/* Patient Info */}
          <div className="themed-card mosaic-glass-card rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 flex items-center justify-center">
              <User className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="font-metric-urban text-[10px] font-black uppercase tracking-widest text-text-muted mb-1">Patient</p>
              <p className="font-extrabold text-text-main text-sm leading-tight truncate">{report.patient_name || 'Not Found'}</p>
              {report.patient_age && (
                <p className="text-xs text-text-muted mt-0.5 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> {report.patient_age}
                </p>
              )}
            </div>
          </div>
        </motion.div>

        {/* ─── Clinical Triage Safety Banner ─────────────────────────── */}
        {report.triage_alert && (
          <div
            className={`rounded-2xl border p-5 space-y-2 ${
              report.triage_alert.level === 'emergency'
                ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                : 'bg-amber-50 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-black text-sm">
                <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                <span>{report.triage_alert.title}</span>
              </div>
              {report.triage_alert.level === 'emergency' && (
                <Link
                  to="/hospitals"
                  className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-full transition-colors"
                >
                  Find Emergency Hospitals <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed">{report.triage_alert.message}</p>
            {(report.triage_alert.precautions || []).length > 0 && (
              <ul className="list-disc pl-5 text-xs space-y-1 pt-1">
                {report.triage_alert.precautions.map((prec, i) => (
                  <li key={i}>{prec}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* ─── Success / Partial Uncertainty Banner ────────────────────── */}
        {params.length > 0 ? (
          <div className="flex items-center gap-3 bg-emerald-50 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-900 px-5 py-3.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <p className="text-sm font-bold text-emerald-800 dark:text-emerald-400">
              Analysis Complete — {params.length} clinical parameter(s) dynamically extracted and verified against printed ranges.
              {validationSummary?.partial_risk_score && ' (Partial score: some items lack printed ranges or are from a scan.)'}
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-3 bg-amber-50 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-900 px-5 py-3.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <p className="text-sm font-bold text-amber-800 dark:text-amber-400">
              Report was processed but no specific lab parameters were detected. The AI used the full report text for assessment.
            </p>
          </div>
        )}

        {missingOrUnclear.length > 0 && (
          <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              Verification &amp; Uncertainty Notes ({missingOrUnclear.length})
            </div>
            <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900 dark:text-amber-200">
              {missingOrUnclear.slice(0, 6).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        )}

        {/* ─── Main Grid ────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* ── Left: Primary content ──────────────────────────────────── */}
          <div className="lg:col-span-2 space-y-6">

            {/* Parameters Table */}
            {params.length > 0 && (
              <Section title="Dynamically Extracted Parameters & Verification" icon={FlaskConical} iconColor="text-violet-500">
                {/* Search + Filter controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { key: 'all',      label: `All (${params.length})` },
                      { key: 'abnormal', label: `Abnormal (${abnormalParams.length})` },
                      { key: 'normal',   label: `Normal (${normalParams.length})` },
                      { key: 'unclear',  label: `Unclear / Flagged (${unclearParams.length})` },
                    ].map(({ key, label }) => (
                      <button
                        key={key}
                        onClick={() => setParamFilter(key)}
                        className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
                          paramFilter === key
                            ? 'bg-violet-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="relative sm:w-60">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={paramSearch}
                      onChange={(e) => setParamSearch(e.target.value)}
                      placeholder="Filter any parameter..."
                      aria-label="Filter extracted parameters"
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-950">
                      <tr className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                        <th className="px-4 py-3">Parameter &amp; Evidence</th>
                        <th className="px-4 py-3">Value</th>
                        <th className="px-4 py-3">Printed Range &amp; Conf.</th>
                        <th className="px-4 py-3 text-center">Deterministic Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredParams.length > 0 ? (
                        filteredParams.map((p, i) => <ParamRow key={`${p.name}-${i}`} param={p} index={i} />)
                      ) : (
                        <tr>
                          <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                            No extracted parameters match the current filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}

            {/* Adaptive Cross-Report Learned Patterns */}
            {report.learned_patterns && (
              <Section title="Adaptive Cross-Report Pattern Learning" icon={Layers} iconColor="text-cyan-500">
                <div className="space-y-4 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-bold">
                      Compared vs. {report.learned_patterns.historical_reports_compared || 0} prior report(s)
                    </span>
                    {(report.learned_patterns.current_domains || []).map((dom) => (
                      <span key={dom} className="px-2.5 py-1 rounded-full bg-bg-base border border-border-subtle font-semibold uppercase text-[10px]">
                        {dom.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>

                  {(report.learned_patterns.cross_panel_patterns || []).length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-black uppercase tracking-wider text-text-muted">Cross-Panel Patterns Detected</p>
                      {report.learned_patterns.cross_panel_patterns.map((pat, idx) => (
                        <div key={idx} className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 space-y-1">
                          <p className="font-bold text-text-main">{pat.pattern}</p>
                          <p className="text-text-muted">{pat.summary}</p>
                          {(pat.evidence || []).length > 0 && (
                            <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                              Evidence: {pat.evidence.join(' · ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {(report.learned_patterns.overlapping_parameter_trajectories || []).length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-black uppercase tracking-wider text-text-muted">Longitudinal Parameter Changes</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {report.learned_patterns.overlapping_parameter_trajectories.map((tr, idx) => (
                          <div key={idx} className="p-2.5 rounded-xl border border-border-subtle bg-bg-base flex items-center justify-between">
                            <span className="font-bold text-text-main">{tr.parameter}</span>
                            <span className="font-semibold text-text-muted">
                              {tr.previous_value} → {tr.current_value} {tr.unit || ''} ({tr.direction})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(report.learned_patterns.adaptive_details_to_fetch_next || []).length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                      <p className="font-bold text-amber-700 dark:text-amber-300 mb-1">Recommended Additional Tests Based on Your Context</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-text-muted">
                        {report.learned_patterns.adaptive_details_to_fetch_next.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </Section>
            )}

            {/* Medical Concerns */}
            {report.concerns && (
              <Section title="AI Medical Assessment" icon={AlertTriangle} iconColor="text-rose-500">
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{report.concerns}</p>
                {(report.potential_diseases ?? []).length > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2.5">Conditions to Monitor</p>
                    <div className="flex flex-wrap gap-2">
                      {report.potential_diseases.map((d, i) => (
                        <span key={i} className="text-xs font-bold px-3 py-1.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </Section>
            )}

            {/* Doctor Questions */}
            {doctorQuestions.length > 0 && (
              <Section title="Questions to Ask Your Doctor" icon={MessageSquare} iconColor="text-teal-500">
                <div className="space-y-3">
                  {doctorQuestions.map((q, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 bg-teal-50 dark:bg-teal-950/20 rounded-xl border border-teal-100 dark:border-teal-900">
                      <HelpCircle className="w-4 h-4 text-teal-500 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">{q}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Next Steps */}
            {nextSteps.length > 0 && (
              <Section title="Your Next Health Steps" icon={ArrowRight} iconColor="text-blue-500">
                <div className="space-y-3">
                  {nextSteps.map((step, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-black flex-shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{step}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Disclaimer */}
            <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              <Info className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
              <p>
                <span className="font-bold text-slate-700 dark:text-slate-300">Medical Disclaimer: </span>
                This AI analysis is for educational reference only. Always consult a qualified healthcare professional before making any medical decisions or changing treatment plans.
              </p>
            </div>
          </div>

          {/* ── Right: Sidebar ─────────────────────────────────────────── */}
          <div className="space-y-5">

            {/* Abnormal Highlights */}
            {abnormalParams.length > 0 && (
              <Section title="Priority Findings" icon={AlertCircle} iconColor="text-rose-500">
                <div className="space-y-3">
                  {abnormalParams.slice(0, 6).map((p, i) => {
                    const style = getParamStyle(p.status);
                    return (
                      <div key={i} className={`flex items-center justify-between gap-3 p-3 rounded-xl ${style.bg} ${style.border}`}>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{p.name}</p>
                          <p className="text-xs text-slate-500">{p.value} {p.unit}</p>
                        </div>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full whitespace-nowrap uppercase ${style.badge}`}>
                          {p.status}
                        </span>
                      </div>
                    );
                  })}
                  {abnormalParams.length > 6 && (
                    <p className="text-xs text-center text-slate-400 font-medium">+{abnormalParams.length - 6} more abnormal findings in table above</p>
                  )}
                </div>
              </Section>
            )}

            {/* Exercise Plan */}
            {report.exercise_plan && (
              <Section title="Exercise Plan" icon={Dumbbell} iconColor="text-orange-500">
                <div className="space-y-2">
                  {parsePlan(report.exercise_plan).map((item, i) => (
                    <PlanItem key={i} text={item} index={i} />
                  ))}
                </div>
              </Section>
            )}

            {/* Nutrition Plan */}
            {report.food_plan && (
              <Section title="Nutrition Plan" icon={Utensils} iconColor="text-green-500">
                <div className="space-y-2">
                  {parsePlan(report.food_plan).map((item, i) => (
                    <PlanItem key={i} text={item} index={i} />
                  ))}
                </div>
              </Section>
            )}

            {/* Optional Calibrated Tabular Signal */}
            {tabularSignal && tabularSignal.available && (
              <Section title="Tabular Risk Signal (Optional ML)" icon={ShieldCheck} iconColor="text-cyan-500">
                <div className="space-y-2 text-xs">
                  <div className="flex items-baseline justify-between">
                    <span className="text-slate-500 font-semibold">Calibrated Signal</span>
                    <span className="text-lg font-black text-cyan-600 dark:text-cyan-400">
                      {tabularSignal.risk_score_signal} / 100
                    </span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Model: <span className="font-semibold">{tabularSignal.dataset_name}</span> ({tabularSignal.features_present?.length || 0} canonical features observed)
                  </p>
                  <p className="text-[10px] text-slate-400 leading-relaxed">{tabularSignal.disclaimer}</p>
                </div>
              </Section>
            )}

            {/* Quick Actions */}
            <div className="bg-gradient-to-br from-indigo-600 to-violet-700 rounded-2xl p-5 text-white">
              <ShieldCheck className="w-8 h-8 text-white/80 mb-3" />
              <h4 className="font-extrabold text-base mb-1">Want a detailed view?</h4>
              <p className="text-xs text-indigo-200 mb-4">Open the full report for in-depth analysis, trajectory charts, and more.</p>
              {report.id ? (
                <Link
                  to={`/report/${report.id}`}
                  className="flex items-center justify-center gap-2 bg-white text-indigo-700 font-bold text-sm px-4 py-2.5 rounded-xl hover:bg-indigo-50 transition-colors w-full"
                >
                  <Layers className="w-4 h-4" /> Open Full Report
                </Link>
              ) : (
                <button
                  onClick={onReset}
                  className="flex items-center justify-center gap-2 bg-white text-indigo-700 font-bold text-sm px-4 py-2.5 rounded-xl hover:bg-indigo-50 transition-colors w-full"
                >
                  <Upload className="w-4 h-4" /> Upload New Report
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Upload View ──────────────────────────────────────────────────────────────
const ANALYSIS_ARCHIVE_CARDS = [
  {
    index: 'ARCHIVE · 01',
    category: 'EXTRACTION',
    title: 'Multi-Engine PDF Parsing',
    description: 'Extracts tables and text via pdfplumber, PyMuPDF, and PyPDF2, switching to Gemini Vision OCR for scanned documents.',
  },
  {
    index: 'ARCHIVE · 02',
    category: 'VERIFICATION',
    title: 'Strict Reference Fidelity',
    description: 'Preserves exact lab values, units, and patient demographics without inventing missing figures.',
  },
  {
    index: 'ARCHIVE · 03',
    category: 'CONTINUITY',
    title: 'Longitudinal Delta Check',
    description: 'Compares newly uploaded results against prior reports to track Improving or Worsening trajectories.',
  },
];

function UploadView({ file, setFile, clinicalIntake, setClinicalIntake, loading, error, onSubmit, wakingUp, isAuthError, onRelogin }) {
  const intakeComplete = isClinicalTriageComplete(clinicalIntake);
  return (
    <div className="min-h-screen bg-bg-base py-8 px-4 sm:px-6">
      <div className="max-w-5xl w-full mx-auto space-y-8">
        <div className="max-w-2xl mx-auto">
          {/* Halden Port Editorial Upload Header */}
          <div className="themed-surface halden-editorial-header rounded-2xl p-6 sm:p-8 text-center mb-6">
            <div className="inline-flex items-center gap-2 bg-indigo-500/10 text-indigo-600 dark:text-cyan-300 border border-indigo-500/20 text-[11px] font-metric-urban font-black uppercase tracking-[0.16em] px-4 py-1.5 rounded-full mb-4">
              <Heart className="w-3.5 h-3.5" /> Clinical Report Ingestion
            </div>
            <h1 className="font-display-serif text-3xl sm:text-4xl font-semibold mb-3">
              Upload Your Medical Report
            </h1>
            <p className="opacity-75 text-sm max-w-lg mx-auto leading-relaxed">
              Upload any PDF medical report — blood tests, lipid panels, thyroid, kidney, liver function, or scans.
              Our pipeline adapts to changing test parameters and checks serious conditions first for safe guidance.
            </p>
          </div>

          <div className="themed-card mosaic-glass-card rounded-3xl p-6 sm:p-8 space-y-4">
            {loading ? (
              <AnalysisLoader wakingUp={wakingUp} />
            ) : (
              <>
                <ReportUpload
                  file={file}
                  setFile={setFile}
                  loading={loading}
                  onSubmit={onSubmit}
                  error={error && !isAuthError ? null : error}
                  intakeComplete={intakeComplete}
                >
                  {error && !isAuthError && (
                    <MedicalCrashAnimation
                      compact
                      title="Analysis Connection Interrupted"
                      message={error}
                      onRetry={onSubmit}
                      retryLabel="Retry Analysis"
                      showHomeLink={false}
                    />
                  )}
                  <ClinicalTriageStep
                    intake={clinicalIntake}
                    onChange={setClinicalIntake}
                    disabled={loading}
                  />
                </ReportUpload>

                {isAuthError && (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-4 py-3">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Your authentication session expired or is missing a valid token. Sign in again to analyze your report.
                    </p>
                    <button
                      type="button"
                      onClick={onRelogin}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition-colors flex-shrink-0 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" /> Sign In Again
                    </button>
                  </div>
                )}

                <div className="flex items-start gap-2 pt-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                  <span>
                    Educational decision-support only. Extracted biomarkers are verified against printed ranges and should be reviewed with a licensed physician.
                  </span>
                </div>
              </>
            )}
          </div>

          <p className="text-center text-xs text-slate-400 mt-4">
            <Link to="/dashboard" className="hover:text-indigo-600 font-medium transition-colors">← Back to Dashboard</Link>
          </p>
        </div>

        {/* Vertex Precision AI Pipeline Strip */}
        <div className="themed-surface vertex-showcase-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 font-metric-urban text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-300">
              Vertex Pipeline · 3-Stage Extraction + Deterministic Audit
            </span>
            <p className="text-xs text-slate-300">
              Table-aligned parsing, Vision OCR fallback for scans, numeric range verification, and n8n alert thresholds (≥ 70 High / ≥ 85 Critical).
            </p>
          </div>
          <Link
            to="/services"
            className="vertex-bottom-lit-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold flex-shrink-0"
          >
            Inspect Pipeline <ArrowRight className="w-3.5 h-3.5 text-cyan-300" />
          </Link>
        </div>

        {/* ATRIUM MTL Editorial Archive Band */}
        <AtriumEditorialBand
          eyebrow="DIAGNOSTIC ARCHIVE · OPEN-SCHEMA EXTRACTION"
          title="Every Biomarker Indexed with Editorial Clarity"
          subtitle="Structured ingestion across digital and scanned PDFs, organized for rapid clinician review."
          cards={ANALYSIS_ARCHIVE_CARDS}
        />
      </div>
    </div>
  );
}

const INITIAL_CLINICAL_INTAKE = {
  serious_conditions: [],
  red_flag_symptoms: [],
  medications: '',
  notes: '',
  confirmed_no_conditions: false,
  confirmed_no_symptoms: false,
};

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function Analysis() {
  const [file, setFile] = useState(null);
  const [clinicalIntake, setClinicalIntake] = useState(INITIAL_CLINICAL_INTAKE);
  const [loading, setLoading] = useState(false);
  const [wakingUp, setWakingUp] = useState(false);
  const [error, setError] = useState('');
  const [isAuthError, setIsAuthError] = useState(false);
  const [report, setReport] = useState(null);
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleUpload = async () => {
    if (!file) return;
    if (!isClinicalTriageComplete(clinicalIntake)) {
      setError('Please complete the Serious Condition & Safety Triage check before running analysis.');
      return;
    }
    setError('');
    setIsAuthError(false);
    setLoading(true);
    setWakingUp(false);

    const timer = setTimeout(() => {
      setWakingUp(true);
    }, 6000);

    const user = getUser();
    if (!user?.token) {
      clearTimeout(timer);
      setLoading(false);
      setIsAuthError(true);
      setError('Not authenticated. Please sign in again to analyze your report.');
      return;
    }

    try {
      const payloadIntake = {
        serious_conditions: clinicalIntake.serious_conditions,
        red_flag_symptoms: clinicalIntake.red_flag_symptoms,
        medications: clinicalIntake.medications || null,
        notes: clinicalIntake.notes || null,
        confirmed_no_conditions: clinicalIntake.confirmed_no_conditions,
      };
      const data = await apiService.uploadReport(file, user?.id, payloadIntake);
      setReport(data);
    } catch (err) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail;
      const authProblem = status === 401 || (status === 403 && detail === 'Not authenticated');
      setIsAuthError(authProblem);
      const msg =
        err.friendlyMessage ||
        detail ||
        err?.message ||
        'Upload failed. Please check the file and try again.';
      setError(msg);
    } finally {
      clearTimeout(timer);
      setLoading(false);
      setWakingUp(false);
    }
  };

  const handleRelogin = () => {
    logout();
    navigate('/login');
  };

  const handleReset = () => {
    setReport(null);
    setFile(null);
    setClinicalIntake(INITIAL_CLINICAL_INTAKE);
    setError('');
    setIsAuthError(false);
  };

  if (report) {
    return <AnalysisResults report={report} onReset={handleReset} />;
  }

  return (
    <UploadView
      file={file}
      setFile={setFile}
      clinicalIntake={clinicalIntake}
      setClinicalIntake={setClinicalIntake}
      loading={loading}
      error={error}
      onSubmit={handleUpload}
      wakingUp={wakingUp}
      isAuthError={isAuthError}
      onRelogin={handleRelogin}
    />
  );
}

