import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Dna, ShieldCheck } from 'lucide-react';

const HEADLINE_WORDS = [
  'Cellular',
  'Precision,',
  'Clinical',
  'Clarity.',
];

const FADE_SECONDS = 1.2;

/**
 * Solvane-inspired dark-mode bio-intelligence showcase:
 * - #150A05 ember-charcoal stage, copper/amber rim glow, #FBEEE3 cream ink, #F1B98A apricot accents
 * - Poster plate + optional dual-stacked <video> crossfade loop (1.2s before duration - FADE)
 * - Procedural double-helix canvas fallback (pauses & freezes on poster frame 0 in reduced-motion)
 * - Masked word-by-word WAAPI entrance + hairline scaleX(0->1) draw + failsafe timer
 */
export default function SolvaneBioHelixShowcase({
  videoSrc = import.meta.env.VITE_SOLVANE_HELIX_VIDEO_URL || '',
  compact = false,
}) {
  const navigate = useNavigate();
  const stageRef = useRef(null);
  const wordRefs = useRef([]);
  const hairlineRef = useRef(null);
  const uiBlockRefs = useRef([]);
  const canvasRef = useRef(null);
  const videoARef = useRef(null);
  const videoBRef = useRef(null);
  const [activeLayer, setActiveLayer] = useState('A');
  const [prefersReduced, setPrefersReduced] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const posterUrl = `${import.meta.env.BASE_URL}solvane-helix-poster.svg`;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Dual-stacked <video> seamless crossfade controller (when videoSrc is configured)
  useEffect(() => {
    if (!videoSrc || prefersReduced) return;
    const vidA = videoARef.current;
    const vidB = videoBRef.current;
    if (!vidA || !vidB) return;

    let current = 'A';
    let switching = false;

    const triggerSwap = (next) => {
      if (switching) return;
      switching = true;
      const incoming = next === 'A' ? vidA : vidB;
      incoming.currentTime = 0;
      incoming.play().catch(() => {});
      setActiveLayer(next);
      setTimeout(() => {
        switching = false;
      }, FADE_SECONDS * 1000);
    };

    const handleTimeA = () => {
      if (current === 'A' && vidA.duration && vidA.currentTime >= Math.max(0, vidA.duration - FADE_SECONDS)) {
        current = 'B';
        triggerSwap('B');
      }
    };
    const handleTimeB = () => {
      if (current === 'B' && vidB.duration && vidB.currentTime >= Math.max(0, vidB.duration - FADE_SECONDS)) {
        current = 'A';
        triggerSwap('A');
      }
    };

    vidA.addEventListener('timeupdate', handleTimeA);
    vidB.addEventListener('timeupdate', handleTimeB);
    vidA.play().catch(() => {});

    return () => {
      vidA.removeEventListener('timeupdate', handleTimeA);
      vidB.removeEventListener('timeupdate', handleTimeB);
    };
  }, [videoSrc, prefersReduced]);

  // Procedural DNA double-helix GPU-friendly canvas loop (frozen to static poster under reduced-motion)
  useEffect(() => {
    if (prefersReduced || videoSrc) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = null;
    let lastTs = performance.now();
    let phase = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const handleVis = () => {
      if (!document.hidden) lastTs = performance.now();
    };
    document.addEventListener('visibilitychange', handleVis);

    const draw = (now) => {
      const dt = Math.min(Math.max(now - lastTs, 0), 50);
      lastTs = now;
      phase += dt * 0.0014;

      const w = canvas.clientWidth || 900;
      const h = canvas.clientHeight || 520;
      ctx.clearRect(0, 0, w, h);

      const centerX = w * 0.68;
      const amp = Math.min(w * 0.14, 125);
      const count = 26;

      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const y = h * 0.08 + t * h * 0.84;
        const angle = t * Math.PI * 3.1 + phase;
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        const x1 = centerX + sinA * amp;
        const x2 = centerX - sinA * amp;

        // Rung line
        ctx.strokeStyle = 'rgba(251, 238, 227, 0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();

        // Strand nodes ordered by pseudo-depth
        const nodes = cosA >= 0
          ? [
              { x: x2, r: 4.5 + (1 - cosA) * 1.5, color: 'rgba(193, 79, 9, 0.85)' },
              { x: x1, r: 6.5 + cosA * 3.0, color: 'rgba(251, 238, 227, 0.95)' },
            ]
          : [
              { x: x1, r: 4.5 + (1 + cosA) * 1.5, color: 'rgba(241, 185, 138, 0.82)' },
              { x: x2, r: 6.5 - cosA * 3.0, color: 'rgba(251, 238, 227, 0.95)' },
            ];

        for (const n of nodes) {
          ctx.fillStyle = n.color;
          ctx.beginPath();
          ctx.arc(n.x, y, n.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, [prefersReduced, videoSrc]);

  // Staged WAAPI intro: masked word rise, hairline scaleX(0->1), staggered UI fade-up
  useEffect(() => {
    if (prefersReduced || typeof Element.prototype.animate !== 'function') return;

    const words = wordRefs.current.filter(Boolean);
    const uiBlocks = uiBlockRefs.current.filter(Boolean);
    const hairline = hairlineRef.current;

    words.forEach((el) => {
      el.style.transform = 'translateY(112%)';
    });
    uiBlocks.forEach((el) => {
      el.style.opacity = '0';
      el.style.transform = 'translate3d(0, 16px, 0)';
    });
    if (hairline) {
      hairline.style.transform = 'scaleX(0)';
    }

    let triggered = false;
    let failsafe = null;

    const play = () => {
      if (triggered) return;
      triggered = true;
      if (failsafe) clearTimeout(failsafe);

      words.forEach((el, idx) => {
        const anim = el.animate(
          [{ transform: 'translateY(112%)' }, { transform: 'translateY(0%)' }],
          {
            duration: 780,
            delay: idx * 90,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'forwards',
          }
        );
        anim.onfinish = () => {
          el.style.transform = 'none';
        };
      });

      if (hairline) {
        const lineAnim = hairline.animate(
          [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
          {
            duration: 850,
            delay: 320,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'forwards',
          }
        );
        lineAnim.onfinish = () => {
          hairline.style.transform = 'scaleX(1)';
        };
      }

      uiBlocks.forEach((el, idx) => {
        const uiAnim = el.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 16px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: 680,
            delay: 260 + idx * 120,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'forwards',
          }
        );
        uiAnim.onfinish = () => {
          el.style.opacity = '1';
          el.style.transform = 'none';
        };
      });
    };

    const runAfterFonts = () => {
      const ready = document.fonts?.ready;
      if (ready && typeof ready.then === 'function') {
        failsafe = setTimeout(play, 750);
        ready.then(play).catch(play);
      } else {
        play();
      }
    };

    let observer = null;
    if (typeof IntersectionObserver !== 'undefined' && stageRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            runAfterFonts();
            observer?.disconnect();
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(stageRef.current);
    } else {
      runAfterFonts();
    }

    return () => {
      if (failsafe) clearTimeout(failsafe);
      observer?.disconnect();
      words.forEach((el) => {
        if (el) el.style.transform = 'none';
      });
      uiBlocks.forEach((el) => {
        if (el) {
          el.style.opacity = '1';
          el.style.transform = 'none';
        }
      });
      if (hairline) hairline.style.transform = 'scaleX(1)';
    };
  }, [prefersReduced]);

  return (
    <section
      ref={stageRef}
      aria-label="Solvane Bio-Intelligence Diagnostic Engine"
      className={`themed-surface solvane-stage overflow-hidden ${
        compact ? 'rounded-3xl mb-8' : 'py-16 md:py-24'
      }`}
    >
      {/* Static poster frame 0 + warm copper/amber rim backdrop */}
      <img
        src={posterUrl}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none select-none"
      />

      {/* Optional dual-stacked seamless crossfade <video> loop */}
      {videoSrc && !prefersReduced && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <video
            ref={videoARef}
            src={videoSrc}
            poster={posterUrl}
            muted
            playsInline
            preload="auto"
            crossOrigin="anonymous"
            className="absolute inset-0 w-full h-full object-cover transition-opacity duration-[1200ms]"
            style={{ opacity: activeLayer === 'A' ? 0.92 : 0 }}
          />
          <video
            ref={videoBRef}
            src={videoSrc}
            poster={posterUrl}
            muted
            playsInline
            preload="auto"
            crossOrigin="anonymous"
            className="absolute inset-0 w-full h-full object-cover transition-opacity duration-[1200ms]"
            style={{ opacity: activeLayer === 'B' ? 0.92 : 0 }}
          />
        </div>
      )}

      {/* Procedural DNA double-helix animation when no external MP4 is configured */}
      {!videoSrc && !prefersReduced && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-80"
        />
      )}

      {/* Bottom vignette shade keeping foreground cards and KPI copy crisp */}
      <div className="solvane-shade absolute inset-0 pointer-events-none" aria-hidden="true" />

      <div className={`relative z-10 max-w-7xl mx-auto px-6 ${compact ? 'py-10 md:py-12' : ''}`}>
        {/* Top Wordmark Eyebrow */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
          <div
            ref={(el) => {
              uiBlockRefs.current[0] = el;
            }}
            className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-[11px] font-inter-tight font-semibold uppercase tracking-[0.18em]"
            style={{
              backgroundColor: 'rgba(58, 26, 12, 0.72)',
              border: '1px solid var(--solvane-hairline)',
              color: 'var(--solvane-apricot)',
            }}
          >
            <Dna className="w-3.5 h-3.5" />
            TONY HEALTH · BIO-INTELLIGENCE ENGINE
          </div>

          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-inter-tight font-semibold tracking-wider uppercase"
            style={{ color: 'rgba(251, 238, 227, 0.72)' }}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#F1B98A]" />
            Open-Schema PDF &amp; Vision OCR
          </span>
        </div>

        {/* Oversized mix-blend-difference Display Statement */}
        <h2 className="font-inter-display solvane-blend-headline text-4xl sm:text-6xl lg:text-[4.5rem] font-bold leading-[0.98] max-w-4xl mb-10">
          {HEADLINE_WORDS.map((word, idx) => (
            <span key={word} className="inline-block overflow-hidden mr-[0.26em] pb-1 align-bottom">
              <span
                ref={(el) => {
                  wordRefs.current[idx] = el;
                }}
                className="inline-block"
              >
                {word}
              </span>
            </span>
          ))}
        </h2>

        {/* Horizontal animated hairline rule */}
        <div
          ref={hairlineRef}
          className="h-px w-full mb-8"
          style={{
            backgroundColor: 'var(--solvane-hairline)',
            transformOrigin: 'left center',
          }}
          aria-hidden="true"
        />

        {/* Editorial Feature Row: Glass micro-card + 2 KPI blocks + Cream CTA pill */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Compact inline glass/hairline feature card */}
          <div
            ref={(el) => {
              uiBlockRefs.current[1] = el;
            }}
            className="lg:col-span-5 themed-card solvane-glass-card rounded-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p
                  className="font-inter-tight text-[10px] font-bold uppercase tracking-[0.18em] mb-1.5"
                  style={{ color: 'var(--solvane-apricot)' }}
                >
                  ANY PANEL · ZERO HARDCODED LISTS
                </p>
                <h3 className="text-base sm:text-lg font-semibold leading-snug" style={{ color: 'var(--solvane-cream)' }}>
                  Dynamic Biomarker &amp; Reference Audit
                </h3>
              </div>
              <button
                type="button"
                onClick={() => navigate('/analysis')}
                aria-label="Open dynamic PDF report analyzer"
                className="solvane-sq flex-shrink-0 cursor-pointer"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'rgba(251, 238, 227, 0.78)' }}>
              Extracts arbitrary doctor-ordered markers from digital or scanned PDFs, verifies numeric bounds against printed ranges, and flags discrepancies before summarizing.
            </p>
          </div>

          {/* Two Platform Metric Blocks separated by vertical hairline */}
          <div
            ref={(el) => {
              uiBlockRefs.current[2] = el;
            }}
            className="lg:col-span-4 themed-card solvane-glass-card rounded-2xl p-5 grid grid-cols-2 divide-x divide-[rgba(251,238,227,0.22)]"
          >
            <div className="pr-4 flex flex-col justify-between">
              <span
                className="font-inter-tight text-[10px] font-bold uppercase tracking-[0.16em]"
                style={{ color: 'var(--solvane-apricot)' }}
              >
                Extraction Engine
              </span>
              <div className="mt-3">
                <p className="font-inter-tight text-3xl sm:text-4xl font-bold leading-none" style={{ color: 'var(--solvane-cream)' }}>
                  3-Stage
                </p>
                <p className="text-[11px] mt-1.5" style={{ color: 'rgba(251, 238, 227, 0.72)' }}>
                  PDF table + Vision OCR
                </p>
              </div>
            </div>

            <div className="pl-4 flex flex-col justify-between">
              <span
                className="font-inter-tight text-[10px] font-bold uppercase tracking-[0.16em]"
                style={{ color: 'var(--solvane-apricot)' }}
              >
                Risk Calibration
              </span>
              <div className="mt-3">
                <p className="font-inter-tight text-3xl sm:text-4xl font-bold leading-none" style={{ color: 'var(--solvane-cream)' }}>
                  0–100
                </p>
                <p className="text-[11px] mt-1.5" style={{ color: 'rgba(251, 238, 227, 0.72)' }}>
                  Deterministic range check
                </p>
              </div>
            </div>
          </div>

          {/* Primary Cream Pill CTA with embedded square arrow */}
          <div
            ref={(el) => {
              uiBlockRefs.current[3] = el;
            }}
            className="lg:col-span-3 flex flex-col justify-between gap-3"
          >
            <button
              type="button"
              onClick={() => navigate('/analysis')}
              className="solvane-cream-pill w-full rounded-full pl-6 pr-2.5 py-2.5 flex items-center justify-between gap-3 font-semibold text-sm cursor-pointer"
            >
              <span>Run Report Analysis</span>
              <span
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: '#1D110A', color: '#F6ECE2' }}
              >
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </button>
            <p className="text-[11px] leading-relaxed px-1" style={{ color: 'rgba(251, 238, 227, 0.68)' }}>
              Educational diagnostics support · Zero fabricated patient data.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
