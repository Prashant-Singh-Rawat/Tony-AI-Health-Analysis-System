import { motion, useReducedMotion } from 'framer-motion';

/**
 * Hospital / Medical Portal Loading Animation
 * Modeled after the Medical Website loader: crisp rounded browser frame,
 * organic medical rose/emerald aura, 3 window status dots + live pulse,
 * rotating Star-of-Life medical emblem, ECG scan line, and sweeping data bars.
 */
export default function MedicalLoadingAnimation({
  title = 'Connecting to Tony Health Systems…',
  subtitle = 'Synchronizing clinical diagnostics and hospital telemetry',
  size = 'md', // 'sm' | 'md' | 'lg'
}) {
  const prefersReduced = useReducedMotion();

  const dimensions =
    size === 'sm'
      ? { box: 'w-20 h-20', svg: 'w-20 h-20', pad: 'py-2' }
      : size === 'lg'
      ? { box: 'w-36 h-36', svg: 'w-36 h-36', pad: 'py-4' }
      : { box: 'w-28 h-28', svg: 'w-28 h-28', pad: 'py-3' };

  return (
    <div className={`flex flex-col items-center justify-center text-center ${dimensions.pad}`}>
      <div className={`relative ${dimensions.box} flex items-center justify-center`}>
        <svg
          viewBox="0 0 160 160"
          className={`${dimensions.svg} overflow-visible`}
          aria-hidden="true"
        >
          {/* Soft organic medical aura blob inside portal frame */}
          <motion.path
            d="M32 62 C36 38, 124 38, 132 66 C140 96, 120 130, 82 132 C46 134, 24 102, 32 62 Z"
            fill="rgba(249, 168, 201, 0.48)"
            className="dark:fill-rose-500/20"
            animate={prefersReduced ? undefined : { scale: [0.97, 1.03, 0.97] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '80px 86px' }}
          />

          {/* Outer floating telemetry accent dot */}
          <motion.circle
            cx="144"
            cy="22"
            r="4"
            fill="#22C55E"
            animate={prefersReduced ? undefined : { scale: [0.8, 1.3, 0.8], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          />

          {/* Rounded browser / medical portal frame */}
          <rect
            x="16"
            y="22"
            width="128"
            height="116"
            rx="22"
            fill="none"
            stroke="#1B2A52"
            className="dark:stroke-slate-200"
            strokeWidth="4.5"
          />

          {/* Header divider line */}
          <line
            x1="16"
            y1="50"
            x2="144"
            y2="50"
            stroke="#1B2A52"
            className="dark:stroke-slate-200"
            strokeWidth="4"
          />

          {/* Top-left 3 browser dots (medical rose fill) */}
          {[36, 54, 72].map((cx, i) => (
            <motion.circle
              key={cx}
              cx={cx}
              cy="36"
              r="5"
              fill="#F47296"
              stroke="#1B2A52"
              className="dark:stroke-slate-200"
              strokeWidth="2.8"
              animate={prefersReduced ? undefined : { opacity: [0.55, 1, 0.55] }}
              transition={{ duration: 1.4, delay: i * 0.2, repeat: Infinity }}
            />
          ))}

          {/* Top-right live monitor green indicator */}
          <motion.circle
            cx="126"
            cy="36"
            r="3.5"
            fill="#10B981"
            animate={prefersReduced ? undefined : { opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.1, repeat: Infinity }}
          />

          {/* Center Medical Star-of-Life (6-spoke asterisk emblem like video) */}
          <motion.g
            animate={prefersReduced ? undefined : { rotate: 360 }}
            transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
            style={{ transformOrigin: '80px 80px' }}
          >
            {[0, 60, 120].map((deg) => (
              <rect
                key={deg}
                x="74"
                y="60"
                width="12"
                height="40"
                rx="6"
                fill="#EF476F"
                stroke="#1B2A52"
                className="dark:stroke-slate-100"
                strokeWidth="3"
                transform={`rotate(${deg} 80 80)`}
              />
            ))}
            <circle cx="80" cy="80" r="6" fill="#FFFFFF" />
          </motion.g>

          {/* Animated horizontal diagnostic scan lines under emblem */}
          <motion.rect
            x="40"
            y="108"
            width="80"
            height="5"
            rx="2.5"
            fill="#1B2A52"
            className="dark:fill-cyan-300"
            animate={prefersReduced ? undefined : { scaleX: [0.35, 1, 0.35], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '40px 110px' }}
          />
          <motion.rect
            x="52"
            y="120"
            width="56"
            height="5"
            rx="2.5"
            fill="#1B2A52"
            className="dark:fill-rose-400"
            animate={prefersReduced ? undefined : { scaleX: [1, 0.4, 1], opacity: [0.9, 0.45, 0.9] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '80px 122px' }}
          />
        </svg>
      </div>

      {title && (
        <p className="font-display-serif text-base sm:text-lg font-semibold text-text-main mt-3">
          {title}
        </p>
      )}
      {subtitle && (
        <p className="text-xs sm:text-sm text-text-muted max-w-md mx-auto mt-1 leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>
  );
}
