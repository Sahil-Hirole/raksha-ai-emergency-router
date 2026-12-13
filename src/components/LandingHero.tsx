import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BG_VIDEO_URL, mountEmergencyPulseCanvas } from './EmergencyPulseBg.ts';
import { LANGUAGE_OPTIONS } from '../lib/i18n.ts';
import type { LanguageCode } from '../lib/types.ts';
import './landingHero.css';

interface LandingHeroProps {
  selectedLanguage: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  onStartReport: (lang?: LanguageCode) => void;
  onNavigateDashboard: () => void;
}

type OverlaySection = 'how' | 'languages' | 'hospitals' | 'menu' | null;

const EASE_OUT_EXPO = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';

function ArrowIcon({ stroke = '#f8fafc' }: { stroke?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M6 14 14 6M7 6h7v7"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LogoMark() {
  return (
    <svg viewBox="0 0 34 34" fill="none" aria-hidden="true">
      <circle cx="17" cy="17" r="15.5" stroke="#f8fafc" strokeWidth="2.2" />
      <path
        d="M3 17h7l3-7 5 14 3-7h10"
        stroke="#f8fafc"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17" cy="9" r="2.6" fill="#fda4af" />
    </svg>
  );
}

/**
 * Dual-video 1.2s crossfade loop when BG_VIDEO_URL is populated.
 */
function CrossfadeVideoBg({ url }: { url: string }) {
  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const vidA = videoARef.current;
    const vidB = videoBRef.current;
    if (!vidA || !vidB) return;

    let active: 'A' | 'B' = 'A';
    let rafId = 0;
    let switching = false;

    vidA.style.opacity = '1';
    vidB.style.opacity = '0';
    vidA.play().catch(() => {});

    const monitor = () => {
      const current = active === 'A' ? vidA : vidB;
      const next = active === 'A' ? vidB : vidA;
      if (
        !switching &&
        Number.isFinite(current.duration) &&
        current.duration > 1.5 &&
        current.duration - current.currentTime <= 1.2
      ) {
        switching = true;
        next.currentTime = 0;
        next.play().catch(() => {});
        next.style.transition = 'opacity 1.2s linear';
        current.style.transition = 'opacity 1.2s linear';
        next.style.opacity = '1';
        current.style.opacity = '0';
        window.setTimeout(() => {
          current.pause();
          active = active === 'A' ? 'B' : 'A';
          switching = false;
        }, 1250);
      }
      rafId = window.requestAnimationFrame(monitor);
    };

    rafId = window.requestAnimationFrame(monitor);
    return () => window.cancelAnimationFrame(rafId);
  }, [url]);

  return (
    <>
      <video
        ref={videoARef}
        src={url}
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <video
        ref={videoBRef}
        src={url}
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />
    </>
  );
}

export const LandingHero: React.FC<LandingHeroProps> = ({
  selectedLanguage,
  onSelectLanguage,
  onStartReport,
  onNavigateDashboard,
}) => {
  const [loaderVisible, setLoaderVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [activeOverlay, setActiveOverlay] = useState<OverlaySection>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loaderRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);

  // Refs for Web Animations API timeline targets
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const ruleRef = useRef<HTMLDivElement | null>(null);
  const fadeRefs = useRef<Array<HTMLElement | null>>([]);

  // Lock body scroll only while landing hero is mounted
  useEffect(() => {
    document.body.classList.add('raksha-hero-active');
    return () => {
      document.body.classList.remove('raksha-hero-active');
    };
  }, []);

  // Close overlays with Escape
  useEffect(() => {
    if (!activeOverlay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveOverlay(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeOverlay]);

  // Apply js-intro before paint when motion is allowed
  useLayoutEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      document.documentElement.classList.remove('js-intro');
      setLoaderVisible(false);
      return;
    }
    document.documentElement.classList.add('js-intro');
    return () => {
      document.documentElement.classList.remove('js-intro');
    };
  }, []);

  // Background pulse + Web Animations API intro timeline (runs once)
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bgCtrl = canvasRef.current
      ? mountEmergencyPulseCanvas(canvasRef.current, reducedMotion)
      : null;

    if (reducedMotion) {
      setLoaderVisible(false);
      document.documentElement.classList.remove('js-intro');
      return () => {
        bgCtrl?.destroy();
      };
    }

    let started = false;
    let failsafeTimer = 0;
    const allAnimations: Animation[] = [];

    const start = () => {
      if (started) return;
      started = true;
      window.clearTimeout(failsafeTimer);

      const animations: Animation[] = [];

      // 1. Loader collapse (delay 1050, duration 600, ease-io)
      if (loaderRef.current) {
        const loaderAnim = loaderRef.current.animate(
          [
            { clipPath: 'inset(0 0 0 0)' },
            { clipPath: 'inset(100% 0 0 0)' },
          ],
          {
            delay: 1050,
            duration: 600,
            easing: EASE_IN_OUT,
            fill: 'forwards',
          },
        );
        loaderAnim.pause();
        loaderAnim.onfinish = () => {
          setLoaderVisible(false);
        };
        animations.push(loaderAnim);
      }

      // 2. Headline words rise in reading order (even steps across 1450..2450ms)
      const words = wordRefs.current.filter((el): el is HTMLSpanElement => el !== null);
      const wordCount = words.length;
      const minDelay = 1450;
      const maxDelay = 2450;
      words.forEach((wordEl, idx) => {
        const delay =
          wordCount <= 1
            ? minDelay
            : Math.round(minDelay + ((maxDelay - minDelay) * idx) / (wordCount - 1));
        const anim = wordEl.animate(
          [
            { transform: 'translateY(112%)' },
            { transform: 'translateY(0)' },
          ],
          {
            delay,
            duration: 700,
            easing: EASE_OUT_EXPO,
            fill: 'forwards',
          },
        );
        anim.pause();
        animations.push(anim);
      });

      // 3. UI stagger (logo, nav, card, mini map card, stat 1, vsep, stat 2, copy, CTA, disclaimer)
      const fades = fadeRefs.current.filter((el): el is HTMLElement => el !== null);
      fades.forEach((fadeEl, idx) => {
        const anim = fadeEl.animate(
          [
            { opacity: 0, transform: 'translateY(14px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          {
            delay: 1700 + idx * 80,
            duration: 800,
            easing: EASE_OUT_EXPO,
            fill: 'forwards',
          },
        );
        anim.pause();
        animations.push(anim);
      });

      // 4. Divider draws from left (delay 2050, duration 900, ease-io)
      if (ruleRef.current) {
        const ruleAnim = ruleRef.current.animate(
          [
            { transform: 'scaleX(0)' },
            { transform: 'scaleX(1)' },
          ],
          {
            delay: 2050,
            duration: 900,
            easing: EASE_IN_OUT,
            fill: 'forwards',
          },
        );
        ruleAnim.pause();
        animations.push(ruleAnim);
      }

      allAnimations.push(...animations);

      // Play all animations together on one synchronized timeline
      for (const anim of animations) {
        anim.play();
      }

      // Start background animation at 1050ms
      bgCtrl?.startAnimation(1050);

      // Remove js-intro and release fill-forwards cascade locks when the last animation finishes
      Promise.allSettled(animations.map((a) => a.finished)).then(() => {
        document.documentElement.classList.remove('js-intro');
        for (const anim of animations) {
          anim.cancel();
        }
      });
    };

    const fontsTimeout = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1200);
    });
    const fontsReady =
      document.fonts && document.fonts.ready
        ? document.fonts.ready.then(() => undefined).catch(() => undefined)
        : Promise.resolve();

    Promise.race([fontsReady, fontsTimeout]).then(start);
    failsafeTimer = window.setTimeout(start, 2500);

    return () => {
      window.clearTimeout(failsafeTimer);
      for (const anim of allAnimations) {
        anim.cancel();
      }
      bgCtrl?.destroy();
    };
  }, []);

  const setWordRef = (index: number) => (el: HTMLSpanElement | null) => {
    wordRefs.current[index] = el;
  };

  const setFadeRef = (index: number) => (el: HTMLElement | null) => {
    fadeRefs.current[index] = el;
  };

  const handleReportClick = (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    onStartReport(selectedLanguage);
  };

  const handleCtaKeyDown = (e: React.KeyboardEvent<HTMLAnchorElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onStartReport(selectedLanguage);
    }
  };

  return (
    <>
      <section ref={heroRef} className="hero" aria-label="RakshaAI emergency router hero">
        {/* z0: Background Emergency Pulse */}
        <div className="bg" aria-hidden="true">
          {BG_VIDEO_URL ? (
            <CrossfadeVideoBg url={BG_VIDEO_URL} />
          ) : (
            <canvas ref={canvasRef} data-testid="hero-bg-canvas" />
          )}
        </div>

        {/* z1: Contrast Scrim */}
        <div className="shade" aria-hidden="true" />

        {/* z5: Top-left Logo */}
        <a
          ref={setFadeRef(0)}
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="logo fade"
          aria-label="raksha home"
        >
          <LogoMark />
          <span>raksha</span>
        </a>

        {/* z5: Top-right Nav Pill */}
        <nav ref={setFadeRef(1)} className="nav fade" aria-label="Primary navigation">
          <div className="nav-links">
            <button
              type="button"
              className="nav-link"
              onClick={() => setActiveOverlay('how')}
            >
              How it works
            </button>
            <button
              type="button"
              className="nav-link"
              onClick={() => setActiveOverlay('languages')}
            >
              Languages
            </button>
            <button
              type="button"
              className="nav-link"
              onClick={() => setActiveOverlay('hospitals')}
            >
              Hospitals
            </button>
          </div>
          <button
            type="button"
            className="burger"
            aria-label="Open navigation menu"
            aria-expanded={activeOverlay === 'menu'}
            onClick={() => setActiveOverlay((prev) => (prev === 'menu' ? null : 'menu'))}
          >
            <span />
            <span />
          </button>
        </nav>

        {/* z3: Three-Line Difference-Blend Headline */}
        <h1 className="head" aria-label="Reaching The Right Hospital, Faster.">
          <span className="ln ln1">
            <span className="w">
              <span ref={setWordRef(0)}>Reaching</span>
            </span>
          </span>
          <span className="ln ln2">
            <span className="w">
              <span ref={setWordRef(1)}>The</span>
            </span>
            <span className="sp" aria-hidden="true" />
            <span className="w">
              <span ref={setWordRef(2)}>Right</span>
            </span>
            <span className="sp" aria-hidden="true" />
            <span className="w">
              <span ref={setWordRef(3)}>Hospital</span>
            </span>
          </span>
          <span className="ln ln3">
            <span className="w">
              <span ref={setWordRef(4)}>Faster.</span>
            </span>
          </span>
        </h1>

        {/* z4: Inline Voice-to-Hospital Card */}
        <a
          ref={setFadeRef(2)}
          href="#report"
          onClick={handleReportClick}
          className="card fade"
          aria-label="Speak in your language. We find the hospital."
        >
          <svg
            className="card-tile"
            viewBox="0 0 108 76"
            fill="none"
            aria-hidden="true"
          >
            <rect width="108" height="76" fill="#0d1322" />
            <circle cx="54" cy="38" r="30" fill="#e11d48" fillOpacity="0.14" />
            {/* Sound wave arcs */}
            <path
              d="M27 28c-4 6-4 14 0 20M20 22c-6 9.5-6 22.5 0 32"
              stroke="#fda4af"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.7"
            />
            <path
              d="M81 28c4 6 4 14 0 20M88 22c6 9.5 6 22.5 0 32"
              stroke="#e11d48"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.85"
            />
            {/* Stylised phone frame */}
            <rect
              x="39"
              y="12"
              width="30"
              height="52"
              rx="6"
              fill="#090d16"
              stroke="#f6ece2"
              strokeWidth="1.4"
              strokeOpacity="0.85"
            />
            <line
              x1="49"
              y1="16.5"
              x2="59"
              y2="16.5"
              stroke="#f6ece2"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.45"
            />
            {/* Microphone glyph inside phone */}
            <rect x="50.5" y="26" width="7" height="12" rx="3.5" fill="#e11d48" />
            <path
              d="M47 35a7 7 0 0 0 14 0M54 42v5M50 47h8"
              stroke="#f6ece2"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
          <span className="card-copy">
            Speak in your language.{' '}
            <br />
            We find the hospital.
          </span>
          <span className="sq" aria-hidden="true">
            <ArrowIcon />
          </span>
        </a>

        {/* z3: Hairline Divider */}
        <div ref={ruleRef} className="rule" aria-hidden="true" />

        {/* z4: Mini Map Card */}
        <button
          ref={setFadeRef(3)}
          type="button"
          className="duo-card fade"
          aria-label="Route to hospital"
          onClick={() => setActiveOverlay('hospitals')}
        >
          <svg viewBox="0 0 160 160" fill="none" aria-hidden="true">
            <rect width="160" height="160" fill="#0c1220" />
            {/* Dark city street grid */}
            <g stroke="rgba(248,250,252,0.10)" strokeWidth="1">
              <path d="M0 32H160M0 64H160M0 96H160M0 128H160" />
              <path d="M32 0V160M64 0V160M96 0V160M128 0V160" />
              <path d="M-10 130L145 10" stroke="rgba(248,250,252,0.16)" strokeWidth="1.4" />
            </g>
            {/* Glowing route path */}
            <path
              d="M28 124 C44 102, 54 112, 74 86 C90 65, 102 64, 118 44"
              stroke="#e11d48"
              strokeWidth="6"
              strokeOpacity="0.24"
              strokeLinecap="round"
            />
            <path
              d="M28 124 C44 102, 54 112, 74 86 C90 65, 102 64, 118 44"
              stroke="#fda4af"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Origin dot */}
            <circle cx="28" cy="124" r="5" fill="#f8fafc" fillOpacity="0.25" />
            <circle cx="28" cy="124" r="2.5" fill="#f8fafc" />
            {/* Hospital cross pin */}
            <circle cx="118" cy="44" r="14" fill="#e11d48" fillOpacity="0.22" />
            <circle cx="118" cy="44" r="9" fill="#e11d48" stroke="#f8fafc" strokeWidth="1.5" />
            <path d="M118 39.5V48.5M113.5 44H122.5" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="round" />
            {/* ETA chip */}
            <rect
              x="12"
              y="12"
              width="42"
              height="20"
              rx="6"
              fill="#090d16"
              fillOpacity="0.88"
              stroke="rgba(248,250,252,0.22)"
            />
            <text
              x="33"
              y="25.5"
              textAnchor="middle"
              fill="#f8fafc"
              fontFamily="Inter Tight, Inter, sans-serif"
              fontSize="10"
              fontWeight="600"
              letterSpacing="0.06em"
            >
              ETA
            </text>
          </svg>
        </button>

        {/* z4: Stat 1 */}
        <div ref={setFadeRef(4)} className="stat s1 fade">
          <b>4</b>
          <small>LANGUAGES</small>
          <p>
            English, Hindi, Kannada,{' '}
            <br />
            Telugu.
          </p>
          <button
            type="button"
            className="sq stat-btn"
            aria-label="Choose triage language"
            onClick={() => setActiveOverlay('languages')}
          >
            <ArrowIcon />
          </button>
        </div>

        {/* z4: Vertical Separator */}
        <div ref={setFadeRef(5)} className="vsep fade" aria-hidden="true" />

        {/* z4: Stat 2 */}
        <div ref={setFadeRef(6)} className="stat s2 fade">
          <b>3</b>
          <small>TOP MATCHES</small>
          <p>
            Hospitals ranked by distance,{' '}
            <br />
            specialty and beds.
          </p>
          <button
            type="button"
            className="sq stat-btn"
            aria-label="View hospital matching details"
            onClick={() => setActiveOverlay('hospitals')}
          >
            <ArrowIcon />
          </button>
        </div>

        {/* z4: Bottom Copy */}
        <p ref={setFadeRef(7)} className="copy fade">
          <u>Voice to triage to route</u> in seconds, so help reaches the right
          hospital faster.
        </p>

        {/* z4: Primary Cream CTA */}
        <a
          ref={setFadeRef(8)}
          href="#report"
          onClick={handleReportClick}
          onKeyDown={handleCtaKeyDown}
          className="cta fade"
          data-testid="hero-report-cta"
        >
          <span>Report Emergency</span>
          <span className="sq" aria-hidden="true">
            <ArrowIcon stroke="#1a0b10" />
          </span>
        </a>

        {/* z4: Prototype Safety Disclaimer */}
        <p ref={setFadeRef(9)} className="disclaimer fade">
          Prototype with simulated hospital data. In a real emergency, call 112.
        </p>
      </section>

      {/* z20: Collapsing Intro Loader (outside .hero) */}
      {loaderVisible && (
        <div ref={loaderRef} className="loader" aria-hidden="true">
          <LogoMark />
          <span className="loader-word">raksha</span>
        </div>
      )}

      {/* z30: Optional Clean Overlay for Nav Links & Stat Cards */}
      {activeOverlay && (
        <div
          className="hero-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="RakshaAI information panel"
          onClick={() => setActiveOverlay(null)}
        >
          <div className="hero-modal" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/15">
              <h2 className="text-lg font-semibold text-[#f8fafc] m-0">
                {activeOverlay === 'how' && 'How RakshaAI Works'}
                {activeOverlay === 'languages' && 'Select Report Language'}
                {activeOverlay === 'hospitals' && 'Simulated Bengaluru Network'}
                {activeOverlay === 'menu' && 'RakshaAI Navigation'}
              </h2>
              <button
                type="button"
                onClick={() => setActiveOverlay(null)}
                aria-label="Close overlay"
                className="min-h-[36px] px-3 rounded-lg border border-white/20 text-xs font-medium text-[#f8fafc] hover:bg-white/10 cursor-pointer"
              >
                Close
              </button>
            </div>

            {activeOverlay === 'how' && (
              <div className="mt-4 space-y-3 text-sm text-slate-200">
                <ol className="space-y-2 list-decimal list-inside">
                  <li>Speak or type the emergency in English, Hindi, Kannada, or Telugu.</li>
                  <li>AI triage structures symptoms, severity, and suggested equipment.</li>
                  <li>Top 3 simulated Bengaluru hospitals are ranked by distance, specialty, and beds.</li>
                  <li>Send WhatsApp/SMS family alerts, hospital pre-alerts, and view static first aid.</li>
                </ol>
                <p className="text-xs text-slate-400">
                  Prototype with simulated hospital data. In a real emergency, call 112.
                </p>
                <div className="pt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveOverlay(null);
                      onStartReport(selectedLanguage);
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#f6ece2] text-[#1a0b10] font-medium text-sm cursor-pointer"
                  >
                    Report Emergency
                  </button>
                </div>
              </div>
            )}

            {activeOverlay === 'languages' && (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-slate-300">
                  Choose a language for voice/text emergency reporting and patient-facing guidance:
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const active = selectedLanguage === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => {
                          onSelectLanguage(opt.code);
                          setActiveOverlay(null);
                          onStartReport(opt.code);
                        }}
                        className={`min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#e11d48] border-[#fda4af] text-white'
                            : 'bg-white/5 border-white/15 text-[#f8fafc] hover:bg-white/10'
                        }`}
                      >
                        <span className="block text-sm font-semibold">{opt.nativeLabel}</span>
                        <span className="block text-xs text-white/70">{opt.englishLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeOverlay === 'hospitals' && (
              <div className="mt-4 space-y-3 text-sm text-slate-200">
                <p>
                  RakshaAI ranks 7 simulated Bengaluru hospitals per session by Haversine travel ETA, specialty match, and available beds, then sends live pre-alerts to the Hospital Dashboard.
                </p>
                <p className="text-xs text-slate-400">
                  Prototype: hospital names, capacities, and bed counts are simulated for demonstration.
                </p>
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveOverlay(null);
                      onNavigateDashboard();
                    }}
                    className="flex-1 min-h-[44px] px-4 rounded-xl border border-white/25 bg-white/10 hover:bg-white/15 text-sm font-medium text-[#f8fafc] cursor-pointer"
                  >
                    Open Hospital Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveOverlay(null);
                      onStartReport(selectedLanguage);
                    }}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#f6ece2] text-[#1a0b10] text-sm font-medium cursor-pointer"
                  >
                    Report Emergency
                  </button>
                </div>
              </div>
            )}

            {activeOverlay === 'menu' && (
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveOverlay(null);
                    onStartReport(selectedLanguage);
                  }}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#f6ece2] text-[#1a0b10] text-sm font-medium text-left cursor-pointer"
                >
                  Report Emergency
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOverlay('how')}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm text-[#f8fafc] text-left cursor-pointer"
                >
                  How it works
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOverlay('languages')}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm text-[#f8fafc] text-left cursor-pointer"
                >
                  Languages (English, हिन्दी, ಕನ್ನಡ, తెలుగు)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveOverlay(null);
                    onNavigateDashboard();
                  }}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm text-[#f8fafc] text-left cursor-pointer"
                >
                  Hospital Dashboard
                </button>
                <a
                  href="tel:112"
                  className="block w-full min-h-[44px] leading-[44px] px-4 rounded-xl bg-[#e11d48] text-white text-sm font-semibold text-center"
                >
                  Call 112 (Real Emergency)
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
