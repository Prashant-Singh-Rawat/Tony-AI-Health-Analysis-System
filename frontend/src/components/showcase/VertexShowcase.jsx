import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpu, ShieldCheck, BellRing, FileSearch, ArrowUpRight,
  CheckCircle2, Sparkles, Layers
} from 'lucide-react';

const CAPABILITY_TIERS = [
  {
    id: 'extraction',
    badge: 'STAGE 01 · EXTRACTION',
    title: 'Multi-Engine PDF & Vision OCR',
    summary:
      'Parses digital lab tables and scanned prescriptions through pdfplumber, PyMuPDF, and PyPDF2—falling back to Gemini Vision OCR when text density is low.',
    icon: FileSearch,
    metrics: [
      { label: 'Text Engines', value: '3-Stage' },
      { label: 'Scan Threshold', value: '< 150 chars' },
      { label: 'Data Rule', value: 'Zero Invention' },
    ],
    highlights: [
      'Preserves original biomarker units and clinical intervals',
      'Regex confidence scoring for patient metadata verification',
      'Handles CBC, Lipid, Thyroid, LFT, KFT, and HbA1c layouts',
    ],
    ctaLabel: 'Open Report Analyzer',
    ctaAction: 'analysis',
  },
  {
    id: 'scoring',
    badge: 'STAGE 02 · INTELLIGENCE',
    title: 'Biomarker & Risk Scoring Engine',
    summary:
      'Structures extracted clinical measurements into a deterministic 0–100 risk index, longitudinal comparisons, and actionable doctor consultation prompts.',
    icon: Cpu,
    metrics: [
      { label: 'Model Tier', value: 'Gemini Flash' },
      { label: 'Risk Scale', value: '0 – 100' },
      { label: 'History Window', value: 'Up to 5 Scans' },
    ],
    highlights: [
      'Flags high, low, and qualitative abnormal markers',
      'Generates tailored nutrition and exercise schedules',
      'Compares incoming panels against historical user reports',
    ],
    ctaLabel: 'Explore Checkup Packages',
    ctaAction: 'checkups',
  },
  {
    id: 'automation',
    badge: 'STAGE 03 · LIFECYCLE',
    title: 'n8n Clinical Alert Cascades',
    summary:
      'Non-blocking webhook automation routes patient summaries, high-risk nudges, and urgent doctor escalations based on configurable threshold gates.',
    icon: BellRing,
    metrics: [
      { label: 'High Risk Gate', value: '≥ 70.0' },
      { label: 'Critical Gate', value: '≥ 85.0' },
      { label: 'Active Flows', value: '10 Webhooks' },
    ],
    highlights: [
      'Async webhook dispatch never blocks report response latency',
      'Dedicated high-risk patient and physician notification channels',
      'Daily medication, diet, and workout reminder workflows',
    ],
    ctaLabel: 'Browse Diagnostic Tests',
    ctaAction: 'tests',
  },
];

export default function VertexShowcase({ onSelectTab }) {
  const [activeId, setActiveId] = useState(CAPABILITY_TIERS[0].id);
  const navigate = useNavigate();

  // GPU-friendly rAF telemetry ring with dt clamping & visibilitychange timestamp reset
  const orbitDotRef = useRef(null);
  const pulseRingRef = useRef(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) return;

    let rafId = null;
    let lastTs = performance.now();
    let elapsed = 0;

    const handleVisibility = () => {
      if (!document.hidden) {
        lastTs = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const tick = (now) => {
      const rawDt = now - lastTs;
      lastTs = now;
      // Clamp dt to 50ms max so tab-switches or hiccups never cause visual jumps
      const dt = Math.min(Math.max(rawDt, 0), 50);
      elapsed += dt;

      const angle = (elapsed * 0.0012) % (Math.PI * 2);
      const x = Math.cos(angle) * 28;
      const y = Math.sin(angle) * 28;
      const scale = 1 + 0.08 * Math.sin(elapsed * 0.003);

      if (orbitDotRef.current) {
        orbitDotRef.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      }
      if (pulseRingRef.current) {
        pulseRingRef.current.style.transform = `scale(${scale.toFixed(3)})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const activeTier = CAPABILITY_TIERS.find((t) => t.id === activeId) || CAPABILITY_TIERS[0];
  const ActiveIcon = activeTier.icon;

  const handleCta = () => {
    if (activeTier.ctaAction === 'analysis') {
      navigate('/analysis');
    } else if (onSelectTab) {
      onSelectTab(activeTier.ctaAction);
    }
  };

  return (
    <section
      aria-label="Clinical Platform Capabilities"
      className="themed-surface vertex-showcase-surface rounded-3xl p-6 md:p-10 mb-8 shadow-2xl overflow-hidden relative"
    >
      {/* Top precision header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-slate-800/80">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-metric-urban font-bold uppercase tracking-[0.16em] bg-cyan-500/10 text-cyan-300 border border-cyan-400/25">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            Vertex Clinical Pipeline Architecture
          </div>
          <h2 className="font-display-serif text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Precision Diagnostics, Staged From Raw PDF to Action Plan
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Inspect how Tony Health verifies biomarkers, computes risk thresholds, and connects diagnostic packages with automated clinical workflows.
          </p>
        </div>

        {/* GPU telemetry indicator */}
        <div className="flex items-center gap-4 self-start lg:self-center bg-slate-900/90 border border-cyan-500/20 rounded-2xl px-4 py-3">
          <div className="relative w-16 h-16 flex items-center justify-center flex-shrink-0" aria-hidden="true">
            <div
              ref={pulseRingRef}
              className="w-14 h-14 rounded-full border border-cyan-400/35 flex items-center justify-center"
              style={{ willChange: 'transform' }}
            >
              <div className="w-8 h-8 rounded-full bg-cyan-400/15 border border-cyan-300/40 flex items-center justify-center">
                <Layers className="w-4 h-4 text-cyan-300" />
              </div>
            </div>
            <div
              ref={orbitDotRef}
              className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#22D3EE] absolute"
              style={{ willChange: 'transform' }}
            />
          </div>
          <div>
            <p className="font-metric-urban text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-300">
              Pipeline Integrity
            </p>
            <p className="text-xs font-bold text-white mt-0.5">Flash-Only Quota Guard</p>
            <p className="text-[11px] text-slate-400">Verified clinical ranges</p>
          </div>
        </div>
      </div>

      {/* Interactive capability pills + precision stage panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-8 items-stretch">
        {/* Left: Precision selector pills */}
        <div className="lg:col-span-5 flex flex-col gap-3" role="tablist" aria-label="Platform Workflow Stages">
          {CAPABILITY_TIERS.map((tier) => {
            const Icon = tier.icon;
            const isActive = tier.id === activeId;
            return (
              <button
                key={tier.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveId(tier.id)}
                className={`themed-card vertex-precision-card text-left rounded-2xl p-4 transition-all cursor-pointer ${
                  isActive
                    ? 'border-cyan-400/70 bg-slate-900/95 shadow-[0_0_24px_rgba(34,211,238,0.14)]'
                    : 'opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        isActive ? 'bg-cyan-400/20 text-cyan-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <span
                        className={`font-metric-urban text-[10px] font-bold uppercase tracking-[0.15em] ${
                          isActive ? 'text-cyan-300' : 'text-slate-400'
                        }`}
                      >
                        {tier.badge}
                      </span>
                      <h3 className="text-sm font-bold text-white mt-0.5">{tier.title}</h3>
                    </div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                      isActive ? 'bg-cyan-400 shadow-[0_0_8px_#22D3EE]' : 'bg-slate-700'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Staged detail card */}
        <div
          key={activeTier.id}
          role="tabpanel"
          className="lg:col-span-7 themed-card vertex-precision-card rounded-2xl p-6 flex flex-col justify-between gap-6"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-400/10 border border-cyan-400/30 text-cyan-300 text-[10px] font-metric-urban font-bold uppercase tracking-[0.15em]">
                <ActiveIcon className="w-3.5 h-3.5" />
                {activeTier.badge}
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5" /> Active Production Flow
              </span>
            </div>

            <div>
              <h3 className="font-display-serif text-xl sm:text-2xl font-semibold text-white">
                {activeTier.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                {activeTier.summary}
              </p>
            </div>

            {/* 3 crisp metric tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {activeTier.metrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2.5"
                >
                  <p className="font-metric-urban text-[10px] uppercase tracking-[0.14em] text-slate-400 font-bold">
                    {m.label}
                  </p>
                  <p className="font-metric-urban text-sm font-extrabold text-cyan-300 mt-0.5">
                    {m.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Highlights */}
            <ul className="space-y-2">
              {activeTier.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-xs text-slate-200">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-2 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              All diagnostic prices below are listed in INR (₹).
            </span>
            <button
              type="button"
              onClick={handleCta}
              className="vertex-bottom-lit-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-xs cursor-pointer"
            >
              {activeTier.ctaLabel} <ArrowUpRight className="w-3.5 h-3.5 text-cyan-300" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
