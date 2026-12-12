import { Sparkles } from 'lucide-react';

const DEFAULT_MARQUEE_ITEMS = [
  'Complete Blood Count (CBC)',
  'Lipid Profile & ApoB',
  'Thyroid Function (TSH / T3 / T4)',
  'Liver Function Panel (LFT)',
  'Kidney & Electrolyte Panel (KFT)',
  'HbA1c & Glycemic Control',
  'Urinalysis & Microscopy',
  'Longitudinal Trend Comparison',
];

/**
 * ATRIUM MTL-inspired editorial archive header + smooth CSS marquee band.
 * Automatically pauses on hover/focus and becomes static under prefers-reduced-motion.
 */
export default function AtriumEditorialBand({
  eyebrow = 'CLINICAL ARCHIVE · EDITORIAL INDEX',
  title = 'Structured Diagnostic Panels & Longitudinal Insights',
  subtitle = 'Every uploaded PDF is indexed by biomarker family, verified against reference ranges, and preserved without synthetic data.',
  marqueeItems = DEFAULT_MARQUEE_ITEMS,
  cards = [],
}) {
  return (
    <section
      aria-label={title}
      className="themed-surface atrium-editorial-surface atrium-grain rounded-3xl p-6 md:p-8 overflow-hidden space-y-6"
    >
      {/* Editorial Top Rule & Heading */}
      <div
        className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b"
        style={{ borderColor: 'var(--atrium-border)' }}
      >
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 font-metric-urban text-[10px] font-extrabold uppercase tracking-[0.2em] opacity-75">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{eyebrow}</span>
          </div>
          <h2 className="font-display-serif text-2xl sm:text-3xl font-semibold tracking-tight leading-tight">
            {title}
          </h2>
        </div>
        <p className="text-xs sm:text-sm opacity-75 max-w-md leading-relaxed">
          {subtitle}
        </p>
      </div>

      {/* Staggered Multi-Column Editorial Cards (optional) */}
      {cards.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          {cards.map((card, idx) => (
            <article
              key={card.index || card.title}
              className={`themed-card rounded-2xl p-5 border transition-transform duration-300 hover:-translate-y-1 ${
                idx === 1 ? 'md:mt-4' : ''
              }`}
              style={{
                backgroundColor: 'var(--atrium-card)',
                borderColor: 'var(--atrium-border)',
              }}
            >
              <div className="flex items-center justify-between text-[10px] font-metric-urban font-extrabold uppercase tracking-[0.18em] opacity-65 mb-3">
                <span>{card.index || `0${idx + 1}`}</span>
                <span>{card.category}</span>
              </div>
              <h3 className="font-display-serif text-lg font-semibold leading-snug mb-2">
                {card.title}
              </h3>
              <p className="text-xs opacity-75 leading-relaxed">{card.description}</p>
            </article>
          ))}
        </div>
      )}

      {/* Continuous Marquee Band (pauses on hover/focus, static in reduced-motion) */}
      {marqueeItems.length > 0 && (
        <div
          className="atrium-marquee-wrapper relative overflow-hidden py-2 border-y"
          style={{ borderColor: 'var(--atrium-border)' }}
          tabIndex={0}
          aria-label="Supported diagnostic panels"
        >
          <div className="atrium-marquee-track gap-3">
            {marqueeItems.map((item) => (
              <span
                key={`primary-${item}`}
                className="font-metric-urban text-[11px] font-bold uppercase tracking-[0.14em] px-4 py-1.5 rounded-full border whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--atrium-card)',
                  borderColor: 'var(--atrium-border)',
                }}
              >
                {item}
              </span>
            ))}
            {marqueeItems.map((item) => (
              <span
                key={`dup-${item}`}
                aria-hidden="true"
                className="font-metric-urban text-[11px] font-bold uppercase tracking-[0.14em] px-4 py-1.5 rounded-full border whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--atrium-card)',
                  borderColor: 'var(--atrium-border)',
                }}
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
