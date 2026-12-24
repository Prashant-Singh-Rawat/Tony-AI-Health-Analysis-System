import { motion, useReducedMotion } from 'framer-motion';
import { RefreshCw, Home, Hospital } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Medical Website Crash / System Error Animation
 * Vector-animated clinical portal showing a disrupted ECG line, alert window,
 * medical cross warning badge, and instant recovery actions.
 */
export default function MedicalCrashAnimation({
  title = 'Clinical Connection Interrupted',
  message = 'Our medical system encountered a temporary error or the backend server is waking up.',
  onRetry,
  retryLabel = 'Retry Connection',
  showHomeLink = true,
  compact = false,
}) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      className={`themed-card mosaic-glass-card rounded-3xl border border-rose-500/25 text-center ${
        compact ? 'p-6 space-y-4' : 'p-8 sm:p-10 max-w-xl mx-auto space-y-5'
      }`}
      role="alert"
    >
      {/* Animated Medical Crash Browser Scene */}
      <div className={`relative mx-auto ${compact ? 'w-32 h-28' : 'w-44 h-36'} flex items-center justify-center`}>
        <svg viewBox="0 0 200 165" className="w-full h-full overflow-visible" aria-hidden="true">
          {/* Soft alert halo */}
          <motion.ellipse
            cx="100"
            cy="88"
            rx="78"
            ry="58"
            fill="rgba(244, 63, 94, 0.12)"
            animate={prefersReduced ? undefined : { scale: [0.96, 1.04, 0.96] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '100px 88px' }}
          />

          {/* Tilted / jolted browser frame */}
          <motion.g
            animate={prefersReduced ? undefined : { rotate: [-1.5, 1.5, -1.5], y: [0, -3, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '100px 85px' }}
          >
            <rect
              x="22"
              y="22"
              width="156"
              height="116"
              rx="18"
              className="fill-white dark:fill-slate-900 stroke-[#1B2A52] dark:stroke-slate-200"
              strokeWidth="4"
            />
            <line
              x1="22"
              y1="48"
              x2="178"
              y2="48"
              className="stroke-[#1B2A52] dark:stroke-slate-200"
              strokeWidth="3.5"
            />

            {/* Header dots with red error blink */}
            <motion.circle
              cx="40"
              cy="35"
              r="4.5"
              fill="#EF4444"
              animate={prefersReduced ? undefined : { opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 0.9, repeat: Infinity }}
            />
            <circle cx="56" cy="35" r="4.5" fill="#F59E0B" />
            <circle cx="72" cy="35" r="4.5" fill="#94A3B8" />

            {/* Broken ECG pulse flatlining */}
            <motion.path
              d="M36 96 L64 96 L74 74 L86 112 L96 84 L104 96 L118 96"
              fill="none"
              stroke="#EF4444"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              animate={prefersReduced ? undefined : { pathLength: [0.4, 1, 0.4] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <line
              x1="128"
              y1="96"
              x2="164"
              y2="96"
              stroke="#CBD5E1"
              strokeWidth="3.5"
              strokeDasharray="6 6"
              strokeLinecap="round"
            />

            {/* Medical crash triangle badge */}
            <motion.g
              animate={prefersReduced ? undefined : { scale: [1, 1.08, 1] }}
              transition={{ duration: 1.5, repeat: Infinity }}
              style={{ transformOrigin: '146px 68px' }}
            >
              <circle cx="146" cy="68" r="18" fill="#FEF2F2" stroke="#EF4444" strokeWidth="3" />
              <rect x="143.5" y="57" width="5" height="13" rx="2.5" fill="#EF4444" />
              <circle cx="146" cy="76" r="2.8" fill="#EF4444" />
            </motion.g>
          </motion.g>

          {/* Disconnected plug / spark accents */}
          <motion.circle
            cx="182"
            cy="26"
            r="4"
            fill="#F43F5E"
            animate={prefersReduced ? undefined : { y: [-2, 4, -2], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1.6, repeat: Infinity }}
          />
          <motion.circle
            cx="18"
            cy="132"
            r="3.5"
            fill="#F59E0B"
            animate={prefersReduced ? undefined : { y: [3, -3, 3], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 2.1, repeat: Infinity }}
          />
        </svg>
      </div>

      <div className="space-y-1.5">
        <span className="font-metric-urban text-[10px] font-black uppercase tracking-[0.18em] text-rose-500 block">
          System Alert · Medical Diagnostics
        </span>
        <h2 className="font-display-serif text-xl sm:text-2xl font-semibold text-text-main">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-text-muted max-w-md mx-auto leading-relaxed">
          {message}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            {retryLabel}
          </button>
        )}
        {showHomeLink && (
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-border-subtle bg-bg-surface hover:bg-bg-surface-hover text-text-main text-xs sm:text-sm font-bold transition-all"
          >
            <Home className="w-4 h-4" />
            Back to Dashboard
          </Link>
        )}
        <Link
          to="/hospitals"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-cyan-300 text-xs font-bold hover:bg-indigo-500/20 transition-all"
        >
          <Hospital className="w-3.5 h-3.5" />
          Emergency Hospitals
        </Link>
      </div>
    </div>
  );
}
