import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, FileSpreadsheet, Activity, AlertTriangle, Download,
  RefreshCw, Database, Layers, TrendingUp, TrendingDown, Minus,
  CheckCircle2, Sparkles, ShieldAlert
} from 'lucide-react';
import apiService from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import MedicalLoadingAnimation from '../components/common/MedicalLoadingAnimation';
import MedicalCrashAnimation from '../components/common/MedicalCrashAnimation';

export default function PatientRecords() {
  const { user } = useAuth();
  const isDoctor = !!user?.is_doctor;
  const [scope, setScope] = useState('clinic');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(isDoctor);
  const [generating, setGenerating] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const loadRecords = useCallback(async (selectedScope) => {
    if (!isDoctor) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiService.getAnalyticsRecords(selectedScope);
      setData(res);
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to load patient records and analytics.');
    } finally {
      setLoading(false);
    }
  }, [isDoctor]);

  useEffect(() => {
    if (!isDoctor) return;
    let active = true;
    apiService.getAnalyticsRecords(scope)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.friendlyMessage || 'Failed to load patient records and analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [scope, isDoctor]);

  if (!isDoctor) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="font-display-serif text-2xl font-semibold text-text-main">
          Doctor-Only Clinic Privacy
        </h1>
        <p className="text-sm text-text-muted leading-relaxed">
          All-patient records and clinic Excel archives are restricted strictly to the authorized main doctor account to protect patient privacy. You can view and analyze all of your own reports in your Dashboard.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/dashboard"
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors"
          >
            Go to My Reports
          </Link>
          <Link
            to="/analysis"
            className="px-5 py-2.5 rounded-xl border border-border-subtle bg-bg-surface text-text-main text-xs font-bold hover:bg-bg-surface-hover transition-colors"
          >
            Analyze My Report
          </Link>
        </div>
      </div>
    );
  }

  const handleScopeChange = (nextScope) => {
    if (nextScope === scope) return;
    setLoading(true);
    setError('');
    setScope(nextScope);
  };

  const handleGenerateAndSaveExcel = async () => {
    setGenerating(true);
    setError('');
    setBanner('');
    try {
      const created = await apiService.generateAndSaveExcel(scope);
      setBanner(`Saved Excel workbook "${created.filename}" (${created.total_patients} patients, ${created.total_analyses} analyses) directly to database.`);
      await loadRecords(scope);
    } catch (err) {
      setError(err.friendlyMessage || 'Could not generate and save Excel workbook.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (exp) => {
    setDownloadingId(exp.id);
    setError('');
    try {
      await apiService.downloadSavedExcel(exp.id, exp.filename);
    } catch (err) {
      setError(err.friendlyMessage || 'Could not download Excel file.');
    } finally {
      setDownloadingId(null);
    }
  };

  const renderRiskDelta = (delta) => {
    if (delta === null || delta === undefined) return <span className="text-text-muted text-xs">First check</span>;
    if (delta > 0) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400">
          <TrendingUp className="w-3.5 h-3.5" /> +{delta}
        </span>
      );
    }
    if (delta < 0) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
          <TrendingDown className="w-3.5 h-3.5" /> {delta}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-text-muted">
        <Minus className="w-3.5 h-3.5" /> 0
      </span>
    );
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="themed-surface halden-editorial-header rounded-2xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 font-metric-urban text-[10px] font-black uppercase tracking-[0.18em] text-indigo-500">
            <Database className="w-3.5 h-3.5" /> Patient Registry &amp; Database Excel Archive
          </div>
          <h1 className="font-display-serif text-3xl font-semibold">
            Patient Analytics &amp; Saved Excel Records
          </h1>
          <p className="text-xs sm:text-sm opacity-75 max-w-2xl">
            Track how many patients were checked, shared problems across patients, current vs. previous analysis history, adaptive parameter schemas, and export multi-sheet Excel workbooks saved directly in your database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-border-subtle bg-bg-base p-1">
            {[
              { id: 'clinic', label: 'All Patients' },
              { id: 'personal', label: 'My Records' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleScopeChange(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  scope === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleGenerateAndSaveExcel}
            disabled={generating || loading}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            {generating ? 'Saving .xlsx to DB…' : 'Generate & Save Excel to DB'}
          </button>
        </div>
      </div>

      {banner && (
        <div className="flex items-center gap-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <MedicalCrashAnimation
          compact
          title="Could Not Load Clinic Records"
          message={error}
          onRetry={() => loadRecords(scope)}
          retryLabel="Retry Loading Records"
        />
      )}

      {loading ? (
        <div className="themed-card mosaic-glass-card rounded-2xl p-10">
          <MedicalLoadingAnimation
            size="lg"
            title="Loading Clinic Registry & Excel Records…"
            subtitle="Aggregating patient check history and stored workbooks"
          />
        </div>
      ) : data && (
        <>
          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="themed-card mosaic-glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-text-muted text-xs font-bold uppercase tracking-wider mb-2">
                <span>Patients</span>
                <Users className="w-4 h-4 text-indigo-500" />
              </div>
              <p className="font-metric-urban text-3xl font-black text-text-main">{data.total_patients}</p>
              <p className="text-[11px] text-text-muted mt-1">Unique individuals</p>
            </div>

            <div className="themed-card mosaic-glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-text-muted text-xs font-bold uppercase tracking-wider mb-2">
                <span>Total Checks</span>
                <Activity className="w-4 h-4 text-cyan-500" />
              </div>
              <p className="font-metric-urban text-3xl font-black text-text-main">{data.total_analyses}</p>
              <p className="text-[11px] text-text-muted mt-1">Current &amp; prior analyses</p>
            </div>

            <div className="themed-card mosaic-glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-text-muted text-xs font-bold uppercase tracking-wider mb-2">
                <span>Problem Types</span>
                <Layers className="w-4 h-4 text-violet-500" />
              </div>
              <p className="font-metric-urban text-3xl font-black text-text-main">{data.distinct_problems_count}</p>
              <p className="text-[11px] text-text-muted mt-1 truncate">Top: {data.top_problem || 'None'}</p>
            </div>

            <div className="themed-card mosaic-glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-text-muted text-xs font-bold uppercase tracking-wider mb-2">
                <span>High Risk</span>
                <AlertTriangle className="w-4 h-4 text-rose-500" />
              </div>
              <p className="font-metric-urban text-3xl font-black text-rose-500">{data.high_risk_analyses}</p>
              <p className="text-[11px] text-text-muted mt-1">Risk score ≥ 70</p>
            </div>

            <div className="themed-card mosaic-glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between text-text-muted text-xs font-bold uppercase tracking-wider mb-2">
                <span>Avg Risk</span>
                <Sparkles className="w-4 h-4 text-amber-500" />
              </div>
              <p className="font-metric-urban text-3xl font-black text-text-main">{data.average_risk_score}</p>
              <p className="text-[11px] text-text-muted mt-1">Out of 100</p>
            </div>
          </div>

          {/* Saved Excel Workbooks Stored in Database */}
          <div className="themed-card mosaic-glass-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-500" />
                <h2 className="font-display-serif text-lg font-semibold text-text-main">
                  Excel Sheets Saved in Database ({(data.saved_exports || []).length})
                </h2>
              </div>
              <span className="text-xs text-text-muted">Stored as .xlsx inside `analytics_exports` table</span>
            </div>

            {(data.saved_exports || []).length === 0 ? (
              <p className="text-xs text-text-muted py-3">
                No Excel snapshot saved yet. Click <strong>Generate &amp; Save Excel to DB</strong> above to create and store a multi-sheet workbook.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border-subtle">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-base text-text-muted uppercase text-[10px] font-black">
                    <tr>
                      <th className="px-4 py-3">Excel Filename</th>
                      <th className="px-4 py-3">Scope</th>
                      <th className="px-4 py-3">Patients</th>
                      <th className="px-4 py-3">Analyses</th>
                      <th className="px-4 py-3">Saved At</th>
                      <th className="px-4 py-3 text-right">Download</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {data.saved_exports.map((exp) => (
                      <tr key={exp.id} className="hover:bg-bg-surface-hover transition-colors">
                        <td className="px-4 py-3 font-semibold text-text-main">{exp.filename}</td>
                        <td className="px-4 py-3 uppercase text-[10px] font-bold text-indigo-500">{exp.scope}</td>
                        <td className="px-4 py-3 font-bold">{exp.total_patients}</td>
                        <td className="px-4 py-3 font-bold">{exp.total_analyses}</td>
                        <td className="px-4 py-3 text-text-muted">
                          {exp.created_at ? new Date(exp.created_at).toLocaleString() : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDownload(exp)}
                            disabled={downloadingId === exp.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {downloadingId === exp.id ? 'Downloading…' : 'Download .xlsx'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Grid: Same Problem Breakdown + Per-Patient Check Frequency */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Problem Breakdown */}
            <div className="themed-card mosaic-glass-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display-serif text-lg font-semibold text-text-main">
                Shared Problems &amp; Condition Breakdown
              </h2>
              {(data.problem_breakdown || []).length === 0 ? (
                <p className="text-xs text-text-muted">No clinical problems recorded yet.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border-subtle">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-bg-base text-text-muted uppercase text-[10px] font-black">
                      <tr>
                        <th className="px-4 py-3">Problem Type</th>
                        <th className="px-4 py-3">Patients</th>
                        <th className="px-4 py-3">Checks</th>
                        <th className="px-4 py-3">Avg Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {data.problem_breakdown.map((pb, idx) => (
                        <tr key={idx} className="hover:bg-bg-surface-hover">
                          <td className="px-4 py-3">
                            <p className="font-bold text-text-main">{pb.problem_type}</p>
                            <p className="text-[11px] text-text-muted truncate max-w-[220px]">
                              {(pb.patient_names || []).join(', ')}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-black text-indigo-600 dark:text-cyan-300">{pb.patient_count}</td>
                          <td className="px-4 py-3 font-semibold">{pb.analyses_count}</td>
                          <td className="px-4 py-3 font-bold">{pb.avg_risk_score}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Per-Patient Current vs Previous */}
            <div className="themed-card mosaic-glass-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display-serif text-lg font-semibold text-text-main">
                Per-Patient Checks &amp; Current vs. Previous Analysis
              </h2>
              {(data.patient_summaries || []).length === 0 ? (
                <p className="text-xs text-text-muted">No patient checks recorded yet.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border-subtle">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-bg-base text-text-muted uppercase text-[10px] font-black">
                      <tr>
                        <th className="px-4 py-3">Patient</th>
                        <th className="px-4 py-3">Times Checked</th>
                        <th className="px-4 py-3">Prev → Current Risk</th>
                        <th className="px-4 py-3">Latest Problem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {data.patient_summaries.map((p, idx) => (
                        <tr key={idx} className="hover:bg-bg-surface-hover">
                          <td className="px-4 py-3">
                            <p className="font-bold text-text-main">{p.patient_name}</p>
                            <p className="text-[11px] text-text-muted">{p.email}</p>
                            {(p.serious_conditions || []).length > 0 && (
                              <p className="text-[10px] text-rose-500 font-semibold mt-0.5">
                                Conditions: {p.serious_conditions.join(', ')}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-cyan-300 font-black">
                              {p.times_checked}x
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-text-main">
                              {p.previous_risk_score !== null && p.previous_risk_score !== undefined
                                ? `${p.previous_risk_score} → ${p.latest_risk_score}`
                                : p.latest_risk_score}
                            </div>
                            <div>{renderRiskDelta(p.risk_delta)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-text-main">{p.latest_problem}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Learned Adaptive Schemas */}
          {(data.learned_parameter_catalog || []).length > 0 && (
            <div className="themed-card mosaic-glass-card rounded-2xl p-5 space-y-3">
              <h2 className="font-display-serif text-lg font-semibold text-text-main">
                Adaptive Parameter Catalog Learned Across Varying Reports
              </h2>
              <div className="flex flex-wrap gap-2">
                {data.learned_parameter_catalog.slice(0, 24).map((stat) => (
                  <div
                    key={stat.canonical_key}
                    className="px-3 py-2 rounded-xl border border-border-subtle bg-bg-base text-xs"
                  >
                    <span className="font-bold text-text-main">{stat.canonical_key}</span>
                    <span className="text-text-muted ml-1.5 text-[10px] uppercase">[{stat.domain}]</span>
                    <span className="ml-2 text-indigo-500 font-bold">{stat.seen_count}x</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Longitudinal History */}
          {(data.longitudinal_history || []).length > 0 && (
            <div className="themed-card mosaic-glass-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display-serif text-lg font-semibold text-text-main">
                Complete Longitudinal History (Current &amp; Previous)
              </h2>
              <div className="overflow-x-auto rounded-xl border border-border-subtle">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-base text-text-muted uppercase text-[10px] font-black">
                    <tr>
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Visit</th>
                      <th className="px-4 py-3">Problem &amp; Report</th>
                      <th className="px-4 py-3">Risk</th>
                      <th className="px-4 py-3">Params / Patterns</th>
                      <th className="px-4 py-3">View</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {data.longitudinal_history.slice(0, 30).map((row) => (
                      <tr key={row.report_id} className="hover:bg-bg-surface-hover">
                        <td className="px-4 py-3 font-semibold text-text-main">{row.patient_name}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            row.analysis_stage === 'Current'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-slate-500/15 text-text-muted'
                          }`}>
                            #{row.visit_number} · {row.analysis_stage}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-text-main">{row.problem_type}</p>
                          <p className="text-[11px] text-text-muted">{row.pdf_filename}</p>
                        </td>
                        <td className="px-4 py-3 font-black">{row.risk_score}</td>
                        <td className="px-4 py-3 text-text-muted">
                          {row.parameters_count} params ({row.abnormal_count} abn)
                          {(row.cross_panel_patterns || []).length > 0 && (
                            <div className="text-[10px] text-indigo-500 font-semibold">
                              {row.cross_panel_patterns.join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/report/${row.report_id}`}
                            className="text-indigo-500 hover:underline font-bold"
                          >
                            Open
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
