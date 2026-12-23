import { useRef, useState } from 'react';
import {
  UploadCloud, FileText, X, CheckCircle2, ArrowUpRight,
  ShieldCheck, AlertCircle, RefreshCw
} from 'lucide-react';

export default function ReportUpload({ file, setFile, loading, onSubmit, error, intakeComplete = true, children }) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef(null);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped && dropped.type === 'application/pdf') {
      setFile(dropped);
    }
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const currentStep = loading ? 3 : (file && intakeComplete) ? 3 : file ? 2 : 1;

  return (
    <div className="space-y-5">
      {/* Unmistakable 3-Stage Upload-to-Result Indicator */}
      <div className="grid grid-cols-3 gap-2" aria-label="Upload progress steps">
        {[
          { step: 1, label: '01 · Select PDF' },
          { step: 2, label: '02 · Safety Triage' },
          { step: 3, label: '03 · AI Insights' },
        ].map(({ step, label }) => {
          const active = currentStep === step;
          const completed = currentStep > step;
          return (
            <div
              key={step}
              className={`rounded-xl px-3 py-2 text-center border text-[11px] font-metric-urban font-bold uppercase tracking-wider transition-colors ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : completed
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                  : 'bg-slate-100/80 dark:bg-slate-800/60 text-slate-400 border-slate-200 dark:border-slate-800'
              }`}
            >
              {label}
            </div>
          );
        })}
      </div>

      {/* Drop Zone / File Ready Mosaic Glass Card */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !file && inputRef.current?.click()}
        className={`themed-card mosaic-glass-card relative rounded-2xl border-2 border-dashed transition-all duration-200 ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 scale-[1.01] cursor-pointer'
            : file
            ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/20 cursor-default'
            : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 cursor-pointer'
        }`}
        style={{ minHeight: '190px' }}
        role="button"
        aria-label="Upload PDF medical report"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && !file && inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) setFile(e.target.files[0]);
          }}
          disabled={loading}
        />

        <div className="flex flex-col items-center justify-center p-8 sm:p-10 text-center">
          {file ? (
            <div className="w-full max-w-md space-y-4">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-metric-urban font-extrabold uppercase tracking-[0.16em]">
                <CheckCircle2 className="w-3.5 h-3.5" /> File Ready for Extraction
              </div>

              <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-500/25 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-text-main text-sm truncate">{file.name}</p>
                    <p className="text-xs text-text-muted mt-0.5">{formatSize(file.size)} · PDF Document</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 rounded-lg transition-colors flex-shrink-0 cursor-pointer"
                  aria-label="Remove selected file"
                >
                  <X className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            </div>
          ) : (
            <>
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 transition-colors ${
                  isDragging
                    ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                <UploadCloud className="w-7 h-7" />
              </div>
              <p className="font-display-serif text-xl font-semibold text-text-main">
                {isDragging ? 'Drop your medical PDF here' : 'Drag & drop your medical report'}
              </p>
              <p className="text-sm text-text-muted mt-1.5">
                or <span className="text-indigo-600 dark:text-indigo-400 font-semibold underline underline-offset-2">browse local files</span>
              </p>
              <p className="text-xs text-text-muted mt-3 max-w-md">
                Supports any panel — CBC, Lipid, Thyroid, Iron/Ferritin, Vitamins, Liver/Kidney, or Scanned PDFs.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-xl px-4 py-3 text-xs sm:text-sm">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span className="leading-relaxed font-medium">{error}</span>
          </div>
          <button
            type="button"
            onClick={onSubmit}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-200 bg-rose-100 dark:bg-rose-900/50 hover:bg-rose-200/80 px-3 py-1.5 rounded-lg transition-all flex-shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry Analysis
          </button>
        </div>
      )}

      {children}

      {/* Primary Analyze CTA */}
      <button
        type="button"
        onClick={onSubmit}
        disabled={!file || !intakeComplete || loading}
        className={`w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-bold text-sm sm:text-base transition-all duration-200 cursor-pointer ${
          file && intakeComplete && !loading
            ? 'bg-gradient-to-r from-slate-900 via-indigo-900 to-slate-900 dark:from-indigo-600 dark:to-blue-600 text-white shadow-lg hover:-translate-y-0.5'
            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
        }`}
        aria-label="Analyze medical report with AI"
      >
        <FileText className="w-5 h-5" />
        <span>
          {loading
            ? 'Extracting & Analyzing…'
            : !file
            ? 'Select a PDF to Continue'
            : !intakeComplete
            ? 'Complete Safety Triage Above to Analyze'
            : 'Analyze Report with AI'}
        </span>
        {file && intakeComplete && !loading && <ArrowUpRight className="w-4 h-4" />}
      </button>

      <div className="flex items-center justify-center gap-2 text-xs text-text-muted">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
        <span>Processed securely via verified clinical pipelines. Raw PDFs are not shared externally.</span>
      </div>
    </div>
  );
}
