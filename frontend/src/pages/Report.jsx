import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  TrendingUp, TrendingDown, Activity, AlertTriangle, Search,
  ListChecks, ArrowLeft, Download, ShieldCheck, HeartPulse, Info, Trash2
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import apiService from '../services/api';
import { Card, Button, Badge } from '../components';
import { motion } from 'framer-motion';

// New health insight components
import HealthSummaryBar from '../components/analysis/HealthSummaryBar';
import PriorityMarkers from '../components/analysis/PriorityMarkers';
import BiomarkerInsights from '../components/analysis/BiomarkerInsights';
import LifestyleActionMap from '../components/analysis/LifestyleActionMap';
import DoctorQuestions from '../components/analysis/DoctorQuestions';
import TrendReadiness from '../components/analysis/TrendReadiness';
import NextHealthSteps from '../components/analysis/NextHealthSteps';
import { toJpeg } from 'html-to-image';
import ExercisePDFBuilder from '../components/pdf/ExercisePDFBuilder';
import NutritionPDFBuilder from '../components/pdf/NutritionPDFBuilder';

export default function Report() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paramSearch, setParamSearch] = useState('');
  const [paramStatusFilter, setParamStatusFilter] = useState('all');

  const extractedParams = useMemo(() => report?.extracted_parameters ?? [], [report]);
  const filteredParams = useMemo(() => {
    let base = extractedParams;
    if (paramStatusFilter === 'abnormal') {
      base = extractedParams.filter((p) => {
        const s = (p.status || 'unknown').toLowerCase();
        return s !== 'normal' && s !== 'unknown';
      });
    } else if (paramStatusFilter === 'normal') {
      base = extractedParams.filter((p) => (p.status || '').toLowerCase() === 'normal');
    } else if (paramStatusFilter === 'unclear') {
      base = extractedParams.filter((p) => (p.status || 'unknown').toLowerCase() === 'unknown' || !!p.flag_discrepancy);
    }
    const q = paramSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.canonical_name || '').toLowerCase().includes(q) ||
      (p.evidence_snippet || '').toLowerCase().includes(q)
    );
  }, [extractedParams, paramSearch, paramStatusFilter]);

  useEffect(() => {
    const fetchReport = async () => {
      try {
        const data = await apiService.getReportById(id);
        setReport(data);
      } catch (err) {
        setError(err.message || 'Something went wrong.');
      } finally {
        setLoading(false);
      }
    };

    fetchReport();
  }, [id]);

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to permanently delete this report?')) {
      try {
        await apiService.deleteReport(id);
        navigate('/dashboard');
      } catch (err) {
        alert(err.message || 'Could not delete report');
      }
    }
  };

  const downloadPremiumPDF = async (type) => {
    try {
      const elementId = type === 'exercise' ? 'exercise-pdf-template' : 'nutrition-pdf-template';
      const element = document.getElementById(elementId);
      if (!element) {
        alert("Plan data is not ready or missing.");
        return;
      }
      
      const imgData = await toJpeg(element, { 
        quality: 1.0, 
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });
      const pdf = new jsPDF('landscape', 'pt', [1200, 800]);
      pdf.addImage(imgData, 'JPEG', 0, 0, 1200, 800);
      pdf.save(`TonyHealth_${type}_Plan.pdf`);
    } catch (err) {
      console.error("Error generating PDF:", err);
      alert("Error generating PDF: " + (err.message || String(err)));
    }
  };

  const downloadPDF = (title, textContent) => {
    try {
      const pdf = new jsPDF('p', 'pt', 'a4');
      pdf.setFontSize(16);
      pdf.text(title, 40, 40);
      pdf.setFontSize(11);
      
      const splitText = pdf.splitTextToSize(textContent || 'No plan available.', 500);
      pdf.text(splitText, 40, 70);
      
      pdf.save(`TonyHealth_${title.replace(/\s+/g, '_')}.pdf`);
    } catch (err) {
      console.error("Error generating text PDF:", err);
      alert("Error generating PDF");
    }
  };

  const getRiskColor = (score) => {
    if (score >= 70) return 'text-rose-500';
    if (score >= 40) return 'text-amber-500';
    return 'text-emerald-500';
  };

  const getRiskGradient = (score) => {
    if (score >= 70) return 'from-rose-500 to-red-600';
    if (score >= 40) return 'from-amber-400 to-orange-500';
    return 'from-emerald-400 to-teal-500';
  };

  const getStatusIcon = (status) => {
    if (status === 'Improving') return <TrendingUp className="w-5 h-5 text-emerald-500" />;
    if (status === 'Worsening') return <TrendingDown className="w-5 h-5 text-rose-500" />;
    return <Activity className="w-5 h-5 text-brand-primary" />;
  };

  const generateProjectionData = (currentRisk) => {
    if (typeof currentRisk !== 'number') return [];
    return [
      { month: 'Month 0', 'Current Path': currentRisk, 'With Prevention Plan': currentRisk },
      { month: 'Month 1', 'Current Path': Math.min(100, currentRisk * 1.05), 'With Prevention Plan': currentRisk * 0.85 },
      { month: 'Month 2', 'Current Path': Math.min(100, currentRisk * 1.08), 'With Prevention Plan': currentRisk * 0.70 },
      { month: 'Month 3', 'Current Path': Math.min(100, currentRisk * 1.12), 'With Prevention Plan': currentRisk * 0.55 },
      { month: 'Month 4', 'Current Path': Math.min(100, currentRisk * 1.15), 'With Prevention Plan': currentRisk * 0.45 },
      { month: 'Month 5', 'Current Path': Math.min(100, currentRisk * 1.18), 'With Prevention Plan': currentRisk * 0.35 },
      { month: 'Month 6', 'Current Path': Math.min(100, currentRisk * 1.20), 'With Prevention Plan': currentRisk * 0.30 },
    ].map(d => ({
      ...d,
      'Current Path': Math.round(d['Current Path']),
      'With Prevention Plan': Math.round(d['With Prevention Plan'])
    }));
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-200px)] flex flex-col items-center justify-center">
        <HeartPulse className="w-12 h-12 text-brand-primary animate-pulse mb-4" />
        <p className="text-text-muted font-semibold animate-pulse text-sm">Ingesting health records & diagnostics...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="max-w-md mx-auto py-12 text-center space-y-6">
        <div className="w-16 h-16 bg-rose-500/10 rounded-2xl flex items-center justify-center mx-auto text-rose-500">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-text-main">Unable to Load Diagnostics</h2>
        <p className="text-text-muted text-sm">
          Something went wrong loading this report. It may have been deleted or access permission was revoked.
        </p>
        <Button onClick={() => navigate('/dashboard')} variant="primary" className="w-full">
          Back to Dashboard
        </Button>
      </div>
    );
  }

  const chartData = generateProjectionData(report.risk_score);

  let exercisePlanJSON = null;
  let foodPlanJSON = null;
  
  try { 
    exercisePlanJSON = JSON.parse(report.exercise_plan); 
  } catch {
    if (report.exercise_plan && typeof report.exercise_plan === 'string') {
      exercisePlanJSON = {
        plan_overview: { calories_burn: 2000, recommended_days: "5 Days", strength_days: "2 Days", daily_avg: "30 Min" },
        guidelines: [report.exercise_plan],
        schedule: [
          { day: "MON", activity: "Cardio", intensity: "Moderate", duration: "30 Min" },
          { day: "TUE", activity: "Strength", intensity: "Light", duration: "30 Min" },
          { day: "WED", activity: "Active Recovery", intensity: "Low", duration: "20 Min" },
          { day: "THU", activity: "Cardio", intensity: "Moderate", duration: "30 Min" },
          { day: "FRI", activity: "Strength", intensity: "Light", duration: "30 Min" },
          { day: "SAT", activity: "Outdoor Activity", intensity: "Moderate", duration: "45 Min" },
          { day: "SUN", activity: "Rest", intensity: "None", duration: "0 Min" }
        ],
        benefits: ["Improved Health", "More Energy", "Better Sleep", "Stronger Heart"]
      };
    }
  }

  try { 
    foodPlanJSON = JSON.parse(report.food_plan); 
  } catch {
    if (report.food_plan && typeof report.food_plan === 'string') {
      foodPlanJSON = {
        nutrition_overview: { focus: ["Balanced Diet"], guidelines: [report.food_plan], hydration_glasses: 8 },
        recommendations: { foods_to_eat: [{name: "Veggies", benefit: "Vitamins"}], foods_to_avoid: ["Junk food"], nutrition_tip: "Eat well, live well!" },
        daily_meals: [
          { day: "Mon", breakfast: "Healthy Breakfast", lunch: "Balanced Meal", snack: "Fruit", dinner: "Light Dinner" },
          { day: "Tue", breakfast: "Healthy Breakfast", lunch: "Balanced Meal", snack: "Fruit", dinner: "Light Dinner" },
          { day: "Wed", breakfast: "Healthy Breakfast", lunch: "Balanced Meal", snack: "Fruit", dinner: "Light Dinner" },
          { day: "Thu", breakfast: "Healthy Breakfast", lunch: "Balanced Meal", snack: "Fruit", dinner: "Light Dinner" },
          { day: "Fri", breakfast: "Healthy Breakfast", lunch: "Balanced Meal", snack: "Fruit", dinner: "Light Dinner" },
          { day: "Sat", breakfast: "Healthy Breakfast", lunch: "Balanced Meal", snack: "Fruit", dinner: "Light Dinner" },
          { day: "Sun", breakfast: "Healthy Breakfast", lunch: "Balanced Meal", snack: "Fruit", dinner: "Light Dinner" }
        ]
      };
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-8"
    >
      <div style={{ position: 'absolute', left: '-9999px', top: 0 }}>
        {exercisePlanJSON && <ExercisePDFBuilder plan={exercisePlanJSON} patientName={report.patient_name || 'Patient'} reportDate={new Date(report.timestamp).toLocaleDateString()} />}
        {foodPlanJSON && <NutritionPDFBuilder plan={foodPlanJSON} patientName={report.patient_name || 'Patient'} reportDate={new Date(report.timestamp).toLocaleDateString()} />}
      </div>
      
      {/* Top Bar Navigation & Actions */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/dashboard')}
          className="inline-flex items-center gap-2 text-xs font-bold text-text-muted hover:text-text-main transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </button>

        <button
          onClick={handleDelete}
          className="inline-flex items-center gap-2 text-xs font-bold text-rose-500 hover:text-rose-600 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-lg transition-colors border border-rose-100"
        >
          <Trash2 className="w-4 h-4" /> Delete Report
        </button>
      </div>

      {/* Main Diagnostic Card Layout (Halden Port + Mosaic Glass) */}
      <div className="themed-card mosaic-glass-card rounded-3xl overflow-hidden">
        {/* Halden Port Architectural Banner */}
        <div className="themed-surface halden-editorial-header border-x-0 border-t-0 px-6 py-7 relative overflow-hidden">
          <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                <span className="font-metric-urban text-[10px] font-extrabold uppercase tracking-[0.18em] opacity-75">
                  REPORT #{report.id} · CLINICAL INTELLIGENCE ARCHIVE
                </span>
              </div>
              <h1 className="font-display-serif text-2xl sm:text-3xl font-semibold tracking-tight">
                AI Health Analysis Report
              </h1>
              <p className="text-xs opacity-75 mt-1">
                {report.pdf_filename ? `${report.pdf_filename} · ` : ''}Personalized open-schema biomarker parsing &amp; verification
              </p>
            </div>
            <div className="text-left sm:text-right themed-card mosaic-glass-card px-4 py-2.5 rounded-xl">
              <span className="font-metric-urban text-[10px] opacity-65 uppercase tracking-widest font-black block">Generated On</span>
              <span className="text-sm font-semibold">{new Date(report.timestamp).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</span>
            </div>
          </div>
        </div>
        {/* Content Container */}
        <div className="p-6 space-y-8">
          
          {/* Health Summary Bar */}
          <HealthSummaryBar
            riskScore={report.risk_score ?? 0}
            overallStatus={report.overall_status}
            diseaseType={report.disease_type}
            parameters={report.extracted_parameters ?? []}
          />

          {/* Clinical Triage Safety Alert */}
          {report.triage_alert && (
            <div
              className={`rounded-2xl border p-4 space-y-1.5 ${
                report.triage_alert.level === 'emergency'
                  ? 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-200'
                  : 'bg-amber-500/10 border-amber-500/35 text-amber-800 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2 font-black text-sm">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{report.triage_alert.title}</span>
              </div>
              <p className="text-xs leading-relaxed">{report.triage_alert.message}</p>
            </div>
          )}

          {/* Cross-Report Adaptive Pattern Learning Summary */}
          {report.learned_patterns && (
            <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/5 p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-300">
                  Adaptive Cross-Report Pattern Insights ({report.learned_patterns.historical_reports_compared || 0} prior report(s))
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(report.learned_patterns.current_domains || []).map((d) => (
                    <span key={d} className="px-2 py-0.5 rounded-full bg-bg-surface border border-border-subtle text-[10px] font-bold uppercase">
                      {d.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              </div>
              {(report.learned_patterns.cross_panel_patterns || []).map((pat, i) => (
                <p key={i} className="text-text-main">
                  <strong>{pat.pattern}:</strong> {pat.summary}
                </p>
              ))}
            </div>
          )}
          
          {/* Patient Details Bar */}
          {(report.patient_name || report.patient_age) && (
            <div className="flex flex-wrap items-center gap-8 p-4 bg-brand-primary/5 rounded-2xl border border-brand-primary/10">
              {report.patient_name && (
                <div>
                  <p className="text-[10px] font-bold text-brand-primary uppercase tracking-wider mb-0.5">Patient Name</p>
                  <p className="text-base font-extrabold text-text-main">{report.patient_name}</p>
                </div>
              )}
              {report.patient_age && (
                <div>
                  <p className="text-[10px] font-bold text-brand-primary uppercase tracking-wider mb-0.5">Age</p>
                  <p className="text-base font-extrabold text-text-main">{report.patient_age} Years</p>
                </div>
              )}
            </div>
          )}

          {/* Top Row Indicators (Mosaic Glass Bento) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Risk Gauge Card */}
            <div className="themed-card mosaic-glass-card rounded-2xl p-6 flex flex-col justify-center">
              <p className="font-metric-urban text-xs font-bold uppercase tracking-wider text-text-muted mb-2">Calculated Risk Score</p>
              <div className="flex items-baseline gap-1.5">
                <span className={`font-metric-urban text-5xl font-black ${getRiskColor(report.risk_score)}`}>
                  {report.risk_score?.toFixed(0)}
                </span>
                <span className="text-sm text-text-muted">/ 100</span>
              </div>
              <div className="w-full bg-border-subtle rounded-full h-1.5 mt-4 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${getRiskGradient(report.risk_score)}`}
                  style={{ width: `${report.risk_score}%` }}
                />
              </div>
            </div>

            {/* Disease Type Info */}
            <div className="themed-card mosaic-glass-card rounded-2xl p-6 flex items-center gap-4">
              <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
                <Activity className="w-6 h-6" />
              </div>
              <div>
                <p className="font-metric-urban text-[10px] font-bold text-text-muted uppercase tracking-wider">Diagnostic Category</p>
                <p className="font-display-serif text-lg font-semibold text-text-main mt-0.5 leading-tight">{report.disease_type || 'General Health'}</p>
              </div>
            </div>

            {/* Overall Status */}
            <div className="themed-card mosaic-glass-card rounded-2xl p-6 flex items-center gap-4">
              <div className="p-3 bg-bg-surface-hover rounded-2xl">
                {getStatusIcon(report.overall_status)}
              </div>
              <div>
                <p className="font-metric-urban text-[10px] font-bold text-text-muted uppercase tracking-wider">Overall Trend</p>
                <p className="font-display-serif text-lg font-semibold text-text-main mt-0.5 leading-tight">{report.overall_status}</p>
              </div>
            </div>
          </div>

          {/* Trajectory Projection Chart */}
          {chartData.length > 0 && (
            <Card>
              <div className="mb-6">
                <h3 className="text-base font-bold text-text-main flex items-center gap-1.5">
                  <TrendingDown className="w-5 h-5 text-brand-accent" /> Projected Health Trajectory
                </h3>
                <p className="text-xs text-text-muted mt-0.5">Estimated risk index decline assuming optimal wellness alignment</p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorPrevention" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--brand-accent)" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="var(--brand-accent)" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorCurrent" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--brand-primary)" stopOpacity={0.15}/>
                        <stop offset="95%" stopColor="var(--brand-primary)" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} domain={[0, 100]} />
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                    <Tooltip contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '12px', color: 'var(--text-main)' }} />
                    <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                    <Area type="monotone" dataKey="Current Path" stroke="var(--brand-primary)" strokeWidth={2.5} fill="url(#colorCurrent)" />
                    <Area type="monotone" dataKey="With Prevention Plan" stroke="var(--brand-accent)" strokeWidth={2.5} fill="url(#colorPrevention)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* Extracted Lab Parameters Table (ATRIUM MTL Archive Rhythm) */}
          {extractedParams.length > 0 && (
            <div
              className="themed-card atrium-editorial-surface atrium-grain rounded-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: 'var(--atrium-border)' }}>
                <div>
                  <span className="font-metric-urban text-[10px] font-bold uppercase tracking-[0.18em] opacity-65 block mb-0.5">
                    ARCHIVE TABLE · {extractedParams.length} PARAMETERS
                  </span>
                  <h3 className="font-display-serif text-base font-semibold flex items-center gap-1.5">
                    <ListChecks className="w-4.5 h-4.5 text-brand-primary" /> Extracted Parameters
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {['all', 'abnormal', 'normal', 'unclear'].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setParamStatusFilter(key)}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg capitalize transition-colors cursor-pointer ${
                        paramStatusFilter === key
                          ? 'bg-brand-primary text-white'
                          : 'bg-bg-base border border-border-subtle text-text-muted hover:text-text-main'
                      }`}
                    >
                      {key}
                    </button>
                  ))}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={paramSearch}
                      onChange={(e) => setParamSearch(e.target.value)}
                      placeholder="Search parameters..."
                      aria-label="Search extracted parameters"
                      className="pl-8 pr-3 py-1 text-xs rounded-lg border border-border-subtle bg-bg-base text-text-main outline-none focus:border-brand-primary"
                    />
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-bg-surface border-b border-border-subtle text-[10px] font-bold text-text-muted uppercase tracking-wider">
                      <th className="px-6 py-3">Parameter &amp; Evidence</th>
                      <th className="px-6 py-3">Measured Value</th>
                      <th className="px-6 py-3">Reference Range &amp; Conf.</th>
                      <th className="px-6 py-3 text-right">Status Flag</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredParams.map((param, idx) => {
                      const effectiveStatus = param.computed_status && param.computed_status !== 'unknown'
                        ? param.computed_status
                        : (param.status || 'unknown');
                      const confPct = typeof param.confidence === 'number' ? Math.round(param.confidence * 100) : null;
                      const showCanon = param.canonical_name && param.canonical_name.toLowerCase() !== (param.name || '').toLowerCase();
                      return (
                        <tr key={`${param.name}-${idx}`} className="hover:bg-bg-surface-hover/20 transition-colors">
                          <td className="px-6 py-3.5 align-top">
                            <div className="font-bold text-text-main">{param.name}</div>
                            {showCanon && (
                              <div className="text-[11px] text-text-muted">Canonical: {param.canonical_name}</div>
                            )}
                            {param.evidence_snippet && (
                              <div className="text-[10px] text-text-muted mt-1 font-mono line-clamp-2">
                                “{param.evidence_snippet}”
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-3.5 font-extrabold text-text-main text-sm align-top whitespace-nowrap">
                            {param.value ?? '—'} <span className="text-[10px] text-text-muted font-normal ml-0.5">{param.unit}</span>
                            {param.reported_flag && (
                              <div className="text-[10px] font-semibold text-text-muted mt-0.5">
                                Printed: {param.reported_flag}
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-3.5 text-text-muted font-medium align-top">
                            <div>{param.reference_range || param.reference_interval || '—'}</div>
                            {confPct !== null && (
                              <div className="text-[10px] opacity-75 mt-1">Conf: {confPct}%</div>
                            )}
                          </td>
                          <td className="px-6 py-3.5 text-right align-top">
                            <Badge variant={effectiveStatus.toLowerCase() === 'normal' ? 'success' : effectiveStatus.toLowerCase() === 'high' ? 'danger' : 'warning'}>
                              {effectiveStatus.toUpperCase()}
                            </Badge>
                            {param.flag_discrepancy && (
                              <p className="text-[10px] text-amber-500 font-semibold mt-1 max-w-[180px] ml-auto leading-tight">
                                {param.flag_discrepancy}
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {report.missing_or_unclear_items && report.missing_or_unclear_items.length > 0 && (
            <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Verification &amp; Uncertainty Notes
              </p>
              <ul className="list-disc pl-5 text-xs text-text-main space-y-1">
                {report.missing_or_unclear_items.slice(0, 6).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* 5. Medical Warnings/Concerns */}
          {report.concerns && (
            <div className="bg-red-500/5 border border-red-500/20 rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-red-500 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" /> AI Clinical Assessment Concerns
              </h3>
              <p className="text-xs text-text-main leading-relaxed font-semibold">{report.concerns}</p>

              {report.potential_diseases && report.potential_diseases.length > 0 && (
                <div className="pt-4 border-t border-border-subtle">
                  <p className="text-[10px] font-bold text-text-muted uppercase tracking-wider mb-2">Target Risk Vectors</p>
                  <div className="flex flex-wrap gap-2">
                    {report.potential_diseases.map((d, idx) => (
                      <Badge key={idx} variant="danger" className="text-[10px]">{d}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. Priority Health Markers */}
          <PriorityMarkers parameters={report.extracted_parameters ?? []} />

          {/* 8. Biomarker Insight Cards */}
          <BiomarkerInsights parameters={report.extracted_parameters ?? []} />

          {/* 9. What To Improve First (Lifestyle Action Mapping) */}
          <LifestyleActionMap parameters={report.extracted_parameters ?? []} />

          {/* 10. Questions To Ask Your Doctor */}
          <DoctorQuestions parameters={report.extracted_parameters ?? []} diseaseType={report.disease_type} />

          {/* 11. Track Progress Over Time (Trend Readiness) */}
          <TrendReadiness currentRisk={report.risk_score ?? 0} />

          {/* 12. Next Health Steps */}
          <NextHealthSteps
            parameters={report.extracted_parameters ?? []}
            hasConcerns={!!report.concerns}
            hasDietPlan={!!report.food_plan}
            hasExercisePlan={!!report.exercise_plan}
          />

          {/* 13. Diet & Exercise Action Plans */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Workout Card */}
            <Card className="flex flex-col justify-between border-border-subtle hover:border-brand-primary/30 transition-colors">
              <div>
                <h3 className="text-base font-bold text-text-main flex items-center gap-2 mb-3">
                  <Activity className="w-5 h-5 text-brand-primary" /> Exercise Recommendation
                </h3>
                <p className="text-xs text-text-muted leading-relaxed mb-6">
                  {exercisePlanJSON ? "Your personalized weekly exercise plan has been generated. It includes a 7-day schedule, calorie goals, and targeted guidelines based on your analysis. Download the PDF for the full breakdown." : report.exercise_plan}
                </p>
              </div>
              <Button
                onClick={() => exercisePlanJSON ? downloadPremiumPDF('exercise') : downloadPDF('Weekly Exercise Plan', report.exercise_plan)}
                variant="secondary"
                className="w-full flex items-center gap-2 text-xs py-3"
              >
                <Download className="w-4 h-4" /> Download Plan PDF
              </Button>
            </Card>

            {/* Nutrition Card */}
            <Card className="flex flex-col justify-between border-border-subtle hover:border-brand-primary/30 transition-colors">
              <div>
                <h3 className="text-base font-bold text-text-main flex items-center gap-2 mb-3">
                  <ListChecks className="w-5 h-5 text-brand-accent" /> Dietary Prevention Plan
                </h3>
                <p className="text-xs text-text-muted leading-relaxed mb-6">
                  {foodPlanJSON ? "Your personalized weekly nutrition plan is ready. It features daily meal recommendations, hydration goals, and foods to prioritize or avoid. Download the PDF for your complete diet guide." : report.food_plan}
                </p>
              </div>
              <Button
                onClick={() => foodPlanJSON ? downloadPremiumPDF('nutrition') : downloadPDF('Weekly Nutrition Plan', report.food_plan)}
                variant="secondary"
                className="w-full flex items-center gap-2 text-xs py-3"
              >
                <Download className="w-4 h-4" /> Download Plan PDF
              </Button>
            </Card>
          </div>

          {/* Medical Disclaimer */}
          <div className="flex items-start gap-2.5 p-4 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-slate-400 font-semibold leading-relaxed">
            <Info className="w-4.5 h-4.5 text-slate-400 mt-0.5 flex-shrink-0" />
            <p>
              <span className="font-bold text-slate-700 dark:text-slate-350">Medical Disclaimer:</span> This analysis is educational and should be reviewed with a qualified doctor. Do not make medical decisions or change treatment plans without seeking professional clinical advice.
            </p>
          </div>

        </div>
      </div>
    </motion.div>
  );
}
