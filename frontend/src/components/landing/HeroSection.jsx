import { useState, useEffect, useRef } from 'react';
import {
  Search, MapPin, Upload, ShieldCheck, Heart, Sparkles,
  Navigation, Award, Moon, Droplets, Activity, ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const POPULAR_SPECIALTIES = [
  { label: 'Cardiologist', icon: '♥' },
  { label: 'Orthopaedics', icon: '🦴' },
  { label: 'Oncology', icon: '🔬' },
  { label: 'Neurology', icon: '🧠' },
  { label: 'Paediatrics', icon: '👶' },
];

// Illustrative wellness cards (clearly labeled as reference/sample guides — never fabricated patient records)
const WELLNESS_PREVIEW_CARDS = [
  {
    id: 'sleep',
    tag: 'SLEEP HYGIENE',
    title: 'Restorative Sleep',
    metric: '7–9 hrs',
    subtitle: 'Illustrative circadian guide · Deep recovery phase',
    icon: Moon,
    fallbackGradient: 'linear-gradient(135deg, rgba(44, 58, 34, 0.22) 0%, rgba(114, 138, 102, 0.16) 100%)',
    accentColor: '#3B5230',
  },
  {
    id: 'biomarkers',
    tag: 'BIOMARKERS · FERRITIN',
    title: 'Iron & Oxygen Stores',
    metric: 'Reference Range',
    subtitle: 'Sample lab extraction · Auto-parsed from uploaded PDFs',
    icon: Droplets,
    fallbackGradient: 'linear-gradient(135deg, rgba(182, 109, 72, 0.20) 0%, rgba(217, 159, 98, 0.14) 100%)',
    accentColor: '#9A5433',
  },
  {
    id: 'hrv',
    tag: 'AUTONOMIC · HRV',
    title: 'Heart Rate Variability',
    metric: 'Balanced Tone',
    subtitle: 'Illustrative cardiac resilience & stress recovery marker',
    icon: Activity,
    fallbackGradient: 'linear-gradient(135deg, rgba(16, 125, 112, 0.18) 0%, rgba(78, 98, 71, 0.16) 100%)',
    accentColor: '#1B6B60',
  },
];

const ECG_HEIGHTS = [38, 22, 88, 14, 34, 82, 52, 24, 16, 92, 26, 58];

export default function HeroSection({ detectedAddress, onBookAppointment }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const heroRef = useRef(null);
  const eyebrowRef = useRef(null);
  const headlineRef = useRef(null);
  const bodyRef = useRef(null);
  const searchRef = useRef(null);
  const cardsWrapRef = useRef(null);
  const hasAnimatedRef = useRef(false);

  // One-time ~1.6s Web Animations API entrance after document.fonts.ready (with failsafe + reduced-motion guard)
  useEffect(() => {
    if (hasAnimatedRef.current) return;
    hasAnimatedRef.current = true;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const targets = [
      eyebrowRef.current,
      headlineRef.current,
      bodyRef.current,
      searchRef.current,
      cardsWrapRef.current,
    ].filter(Boolean);

    if (prefersReducedMotion || targets.length === 0 || typeof Element.prototype.animate !== 'function') {
      return;
    }

    // Prepare initial state only when WAAPI will run
    targets.forEach((el) => {
      el.style.opacity = '0';
      el.style.transform = 'translate3d(0, 18px, 0)';
    });

    let cancelled = false;
    let failsafeTimer = null;

    const runEntrance = () => {
      if (cancelled) return;
      if (failsafeTimer) clearTimeout(failsafeTimer);

      const timings = [
        { delay: 0, duration: 550 },
        { delay: 140, duration: 750 },
        { delay: 320, duration: 680 },
        { delay: 480, duration: 680 },
        { delay: 650, duration: 950 }, // Finishes at ~1600ms total
      ];

      targets.forEach((el, idx) => {
        const cfg = timings[idx] || { delay: idx * 140, duration: 650 };
        const anim = el.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 18px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: cfg.duration,
            delay: cfg.delay,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
          }
        );
        anim.onfinish = () => {
          el.style.opacity = '1';
          el.style.transform = 'none';
        };
      });
    };

    const fontsReady = document.fonts?.ready;
    if (fontsReady && typeof fontsReady.then === 'function') {
      failsafeTimer = setTimeout(runEntrance, 750);
      fontsReady.then(runEntrance).catch(runEntrance);
    } else {
      runEntrance();
    }

    return () => {
      cancelled = true;
      if (failsafeTimer) clearTimeout(failsafeTimer);
      targets.forEach((el) => {
        if (el) {
          el.style.opacity = '1';
          el.style.transform = 'none';
        }
      });
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/hospitals?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <section
      ref={heroRef}
      className="themed-surface mindora-hero-surface relative min-h-[88vh] flex items-center justify-center overflow-hidden py-16 md:py-22"
    >
      {/* Subtle botanical ambient light washes */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className="absolute -top-32 -right-24 w-[440px] h-[440px] rounded-full blur-[95px] opacity-60"
          style={{ background: 'radial-gradient(circle, rgba(139, 168, 120, 0.34) 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-28 -left-24 w-[420px] h-[420px] rounded-full blur-[100px] opacity-55"
          style={{ background: 'radial-gradient(circle, rgba(203, 179, 146, 0.28) 0%, transparent 70%)' }}
        />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 w-full grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left column: Serene editorial headline + search + CTAs */}
        <div className="lg:col-span-7 space-y-7 text-center lg:text-left">
          <div
            ref={eyebrowRef}
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-metric-urban font-bold uppercase tracking-[0.16em]"
            style={{
              backgroundColor: 'rgba(44, 58, 34, 0.08)',
              border: '1px solid var(--mindora-border)',
              color: 'var(--mindora-ink)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Calm Clinical Intelligence · Gemini Vision OCR
          </div>

          <h1
            ref={headlineRef}
            className="font-display-serif text-4xl sm:text-5xl md:text-[3.75rem] font-semibold leading-[1.08] tracking-[-0.02em]"
            style={{ color: 'var(--mindora-ink)' }}
          >
            Your Health Signals,{' '}
            <span className="italic font-medium block sm:inline" style={{ color: 'var(--mindora-muted)' }}>
              Calmly Decoded.
            </span>
          </h1>

          <p
            ref={bodyRef}
            className="font-ui-poppins text-base md:text-[1.0625rem] max-w-xl mx-auto lg:mx-0 leading-relaxed"
            style={{ color: 'var(--mindora-muted)' }}
          >
            Upload clinical PDFs for transparent biomarker extraction, explore sleep and HRV readiness patterns, and find verified care near you—without visual noise.
          </p>

          {/* Search bar + Action CTAs */}
          <div ref={searchRef} className="space-y-4">
            <form
              onSubmit={handleSearchSubmit}
              className="themed-card mindora-glass-card w-full max-w-2xl mx-auto lg:mx-0 rounded-full p-2 flex flex-col md:flex-row items-stretch gap-2"
            >
              <div
                className="flex items-center gap-2 px-4 border-b md:border-b-0 md:border-r py-2 md:py-0 flex-shrink-0"
                style={{ borderColor: 'var(--mindora-border)' }}
              >
                <MapPin className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--mindora-ink)' }} />
                <span className="text-xs font-semibold truncate max-w-[145px]" style={{ color: 'var(--mindora-ink)' }}>
                  {detectedAddress || 'Detecting location…'}
                </span>
              </div>

              <div className="flex-1 flex items-center px-3">
                <Search className="w-4 h-4 mr-2 flex-shrink-0 opacity-60" style={{ color: 'var(--mindora-ink)' }} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search cardiologists, labs, or clinics..."
                  aria-label="Search for doctors, specialists, or clinics"
                  className="w-full bg-transparent py-2.5 text-sm outline-none font-medium placeholder:opacity-60"
                  style={{ color: 'var(--mindora-ink)' }}
                />
              </div>

              <button
                type="submit"
                className="mindora-moss-cta px-7 py-3 rounded-full font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Search className="w-4 h-4" /> Search Care
              </button>
            </form>

            {/* Primary moss pill CTA row */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate('/analysis')}
                className="mindora-moss-cta px-6 py-3 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" /> Analyze PDF Report <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onBookAppointment}
                className="themed-card mindora-glass-card px-6 py-3 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                style={{ color: 'var(--mindora-ink)' }}
              >
                <Heart className="w-4 h-4 text-brand" /> Open Health Portal
              </button>
            </div>

            {/* Popular specialty pills */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-1">
              <span
                className="font-metric-urban text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ color: 'var(--mindora-muted)' }}
              >
                Specialties:
              </span>
              {POPULAR_SPECIALTIES.map(({ label, icon }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => navigate(`/hospitals?q=${encodeURIComponent(label)}`)}
                  className="themed-card mindora-glass-card flex items-center gap-1.5 text-xs font-medium px-3.5 py-1.5 rounded-full cursor-pointer"
                  style={{ color: 'var(--mindora-ink)' }}
                >
                  <span aria-hidden="true">{icon}</span> {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right column: Frosted-glass Mindora wellness cards + clinical preview */}
        <div ref={cardsWrapRef} className="lg:col-span-5 space-y-4">
          {/* Header pill */}
          <div className="flex items-center justify-between px-1">
            <span
              className="font-metric-urban text-[11px] font-bold uppercase tracking-[0.16em]"
              style={{ color: 'var(--mindora-muted)' }}
            >
              Illustrative Wellness Preview
            </span>
            <span
              className="inline-flex items-center gap-1.5 text-[10px] font-metric-urban font-bold uppercase tracking-[0.12em] px-3 py-1 rounded-full"
              style={{
                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                color: '#0F766E',
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5" /> HIPAA Pipeline
            </span>
          </div>

          {/* 3 Frosted-Glass Health Theme Cards (Sleep, Biomarkers/Ferritin, HRV) */}
          <div className="grid grid-cols-1 gap-3.5">
            {WELLNESS_PREVIEW_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.id}
                  className="themed-card mindora-glass-card rounded-3xl p-4 sm:p-5 relative overflow-hidden"
                >
                  {/* Fallback atmospheric gradient backdrop */}
                  <div
                    className="absolute inset-0 opacity-65 pointer-events-none"
                    style={{ background: card.fallbackGradient }}
                    aria-hidden="true"
                  />
                  <div className="relative z-10 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.65)',
                          color: card.accentColor,
                        }}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p
                          className="font-metric-urban text-[10px] font-bold uppercase tracking-[0.16em]"
                          style={{ color: 'var(--mindora-muted)' }}
                        >
                          {card.tag}
                        </p>
                        <h2
                          className="font-display-serif text-lg font-semibold leading-tight truncate"
                          style={{ color: 'var(--mindora-ink)' }}
                        >
                          {card.title}
                        </h2>
                        <p
                          className="text-[11px] leading-snug mt-0.5 line-clamp-1"
                          style={{ color: 'var(--mindora-muted)' }}
                        >
                          {card.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <span
                        className="font-metric-urban text-sm font-extrabold px-3 py-1 rounded-full inline-block"
                        style={{
                          backgroundColor: 'rgba(44, 58, 34, 0.10)',
                          color: 'var(--mindora-ink)',
                        }}
                      >
                        {card.metric}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Serene Clinical ECG Signal Strip + Badges */}
          <div className="themed-card mindora-glass-card rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p
                  className="font-metric-urban text-[10px] font-bold uppercase tracking-[0.16em]"
                  style={{ color: 'var(--mindora-muted)' }}
                >
                  Cardiovascular Signal Guide
                </p>
                <p className="text-xs font-semibold" style={{ color: 'var(--mindora-ink)' }}>
                  Multi-Stage PDF + Vision Extraction
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-metric-urban font-bold px-2.5 py-1 rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                <Award className="w-3.5 h-3.5" /> Gemini 2.5 Flash
              </span>
            </div>

            <div className="flex items-end gap-1.5 h-10 pt-1" aria-hidden="true">
              {ECG_HEIGHTS.map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-full transition-all duration-300"
                  style={{
                    height: `${h}%`,
                    backgroundColor: i % 3 === 0 ? '#2C3A22' : 'rgba(44, 58, 34, 0.35)',
                  }}
                />
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1" style={{ color: 'var(--mindora-muted)' }}>
              <span className="inline-flex items-center gap-1">
                <Navigation className="w-3.5 h-3.5" /> Live GPS Hospital Finder
              </span>
              <span className="font-metric-urban font-bold">Zero Fabricated Data</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
