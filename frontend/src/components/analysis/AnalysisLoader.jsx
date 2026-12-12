import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileSearch, Cpu, ScanText, Microscope,
  Brain, CheckCircle2, ShieldCheck, Check
} from 'lucide-react';

const STAGES = [
  {
    icon: FileSearch,
    label: 'Reading PDF Document…',
    sub: 'Detecting format — digital text or scanned image PDF',
    duration: 2500,
    color: 'from-rose-500 to-red-600',
  },
  {
    icon: Cpu,
    label: 'Running Multi-Engine Extraction…',
    sub: 'Aligning table rows and columns via pdfplumber → PyMuPDF → PyPDF2',
    duration: 3500,
    color: 'from-orange-500 to-amber-500',
  },
  {
    icon: ScanText,
    label: 'Detecting Patient Details…',
    sub: 'Extracting verified demographics without inventing missing fields',
    duration: 3000,
    color: 'from-violet-500 to-purple-600',
  },
  {
    icon: Microscope,
    label: 'Parsing Open-Schema Biomarkers…',
    sub: 'Capturing all test names, values, units, and printed ranges',
    duration: 4000,
    color: 'from-blue-500 to-indigo-600',
  },
  {
    icon: Brain,
    label: 'Generating AI Clinical Insights…',
    sub: 'Gemini Flash structuring findings, lifestyle guidance, and doctor questions',
    duration: 5000,
    color: 'from-emerald-500 to-teal-500',
  },
  {
    icon: CheckCircle2,
    label: 'Running Deterministic Verification…',
    sub: 'Validating numeric comparisons and flagging partial/unclear ranges',
    duration: 1500,
    color: 'from-cyan-500 to-emerald-600',
  },
];

export default function AnalysisLoader({ wakingUp = false }) {
  const [stageIndex, setStageIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let totalMs = 0;
    const timers = [];

    STAGES.forEach((stage, i) => {
      timers.push(setTimeout(() => setStageIndex(i), totalMs));
      totalMs += stage.duration;
    });

    const interval = setInterval(() => {
      setProgress((prev) => (prev >= 95 ? 95 : prev + 0.35));
    }, 80);

    return () => {
      timers.forEach(clearTimeout);
      clearInterval(interval);
    };
  }, []);

  const current = STAGES[stageIndex];
  const Icon = current.icon;

  return (
    <div className="py-8 px-2 sm:px-4 space-y-8">
      {/* Halden Editorial Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-subtle">
        <div>
          <p className="font-metric-urban text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-cyan-400">
            STAGE {stageIndex + 1} OF {STAGES.length} · EXTRACTION &amp; VALIDATION
          </p>
          <h2 className="font-display-serif text-xl sm:text-2xl font-semibold text-text-main mt-0.5">
            Building Clinical Intelligence Report
          </h2>
        </div>
        <span className="font-metric-urban text-sm font-black px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-cyan-300 border border-indigo-500/20">
          {Math.round(progress)}%
        </span>
      </div>

      {/* Central Ring + Current Stage */}
      <div className="flex flex-col items-center text-center">
        <div className="relative w-24 h-24 mb-5">
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
            <circle cx="56" cy="56" r="50" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="5" />
            <motion.circle
              cx="56"
              cy="56"
              r="50"
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={`${Math.round(progress * 3.14)} 314`}
              animate={{ strokeDasharray: `${Math.round(progress * 3.14)} 314` }}
              transition={{ duration: 0.3 }}
            />
          </svg>

          <AnimatePresence mode="wait">
            <motion.div
              key={stageIndex}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-0 flex items-center justify-center"
            >
              <div className={`w-14 h-14 bg-gradient-to-br ${current.color} rounded-2xl flex items-center justify-center shadow-lg`}>
                <Icon className="w-7 h-7 text-white" />
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={stageIndex}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="space-y-1.5"
          >
            <h3 className="text-lg font-extrabold text-text-main tracking-tight">{current.label}</h3>
            <p className="text-text-muted text-xs sm:text-sm max-w-md mx-auto leading-relaxed">{current.sub}</p>
          </motion.div>
        </AnimatePresence>

        {/* Progress Bar */}
        <div className="w-full max-w-md bg-slate-200/80 dark:bg-slate-800 rounded-full h-2 mt-6 overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-brand-primary to-emerald-500"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>
      </div>

      {/* Modular 6-Stage Checklist Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {STAGES.map((st, idx) => {
          const done = idx < stageIndex;
          const active = idx === stageIndex;
          return (
            <div
              key={st.label}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${
                active
                  ? 'bg-indigo-500/10 border-indigo-500/35 text-text-main font-bold'
                  : done
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-semibold'
                  : 'bg-slate-100/60 dark:bg-slate-900/50 border-border-subtle text-text-muted'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black flex-shrink-0 ${
                  done
                    ? 'bg-emerald-500 text-white'
                    : active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-300/60 dark:bg-slate-800 text-text-muted'
                }`}
              >
                {done ? <Check className="w-3 h-3" /> : idx + 1}
              </span>
              <span className="truncate">{st.label.replace('…', '')}</span>
            </div>
          );
        })}
      </div>

      {wakingUp && (
        <div className="p-4 bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 rounded-2xl text-xs max-w-md mx-auto text-center font-semibold leading-relaxed">
          Backend is waking up from standby. The first request can take up to 50 seconds on the Render free plan. Please wait…
        </div>
      )}

      <div className="flex items-center justify-center gap-2 text-[11px] text-text-muted font-semibold">
        <ShieldCheck className="w-4 h-4 text-emerald-500" />
        <span>Zero Fabricated Data · Preserving Exact Printed Values</span>
      </div>
    </div>
  );
}
