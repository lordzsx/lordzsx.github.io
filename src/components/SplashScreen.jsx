import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import logo from '@/assets/my-zord-ring-transparent.webp';
import { APP_VERSION, splashNote } from '../lib/releaseNotes';
import { useLang } from '../lib/i18n';

/**
 * Launch screen: the My Zord ring logo on black, with a live percentage
 * between the two neon rules and LOADING... underneath — the same layout as
 * the supplied brand artwork, but driven by real boot progress.
 */
const MIN_MS = 340;      // never flash by too fast, but never delay a ready app
const MAX_MS = 1450;     // normal finish target once the page is ready
const HARD_MAX_MS = 4500; // slow network: keep the ring alive, never hang forever

export default function SplashScreen({ ready = false, onDone }) {
  const { t, dir, lang } = useLang();
  const [pct, setPct] = useState(1);
  const pctRef = useRef(1);
  const shownRef = useRef(1);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const doneRef = useRef(false);

  useEffect(() => {
    const t0 = performance.now();
    let raf;
    const tick = (now) => {
      const el = now - t0;
      const canFinish = (readyRef.current && el >= MIN_MS) || el >= HARD_MAX_MS;
      // Ease towards 92 while booting. On a slow network the page can stay
      // unready past MAX_MS, so keep the number and ring visibly moving
      // instead of freezing at 92 until the hard cap.
      let target = canFinish ? 100 : Math.min(92, 1 + 91 * (1 - Math.exp(-el / 650)));
      if (!canFinish && el > MAX_MS) {
        target = 92 + 4 * Math.sin((el - MAX_MS) / 300);
      }
      const next = canFinish
        ? Math.min(100, pctRef.current + Math.max(0.8, (target - pctRef.current) * 0.18))
        : Math.max(1, pctRef.current + (target - pctRef.current) * 0.14);
      pctRef.current = next;
      const display = Math.max(1, Math.floor(pctRef.current));
      if (display !== shownRef.current) { shownRef.current = display; setPct(display); }
      if (pctRef.current >= 99.5 && canFinish) {
        if (shownRef.current !== 100) { shownRef.current = 100; setPct(100); }
        if (!doneRef.current) { doneRef.current = true; setTimeout(() => onDone?.(), 80); }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const stageIndex = pct < 30 ? 0 : pct < 65 ? 1 : pct < 100 ? 2 : 3;
  const stage = t(['splash.stage.ui', 'splash.stage.sync', 'splash.stage.data', 'splash.stage.ready'][stageIndex]);
  const readyNow = pct >= 100;
  const ringAngle = (pct / 100) * Math.PI * 2 - Math.PI / 2;
  const ringHeadX = 374 + 250 * Math.cos(ringAngle);
  const ringHeadY = 311 + 220 * Math.sin(ringAngle);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] } }}
      className="zord-splash"
      role="status"
      aria-live="polite"
      aria-label={t('splash.loadingAria')}
    >
      <style>{`
        @keyframes zord-logo-breathe {
          0%, 100% { filter: drop-shadow(0 0 10px rgba(255,20,45,.18)) brightness(.98); }
          50% { filter: drop-shadow(0 0 22px rgba(255,20,45,.34)) brightness(1.04); }
        }
        @keyframes zord-splash-in {
          from { opacity: 0; transform: scale(.94); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes zord-ring-dash { to { stroke-dashoffset: -100; } }
        @keyframes zord-ring-orbit { to { transform: rotate(360deg); } }
        @keyframes zord-loading-glow {
          0%, 100% { opacity: .55; }
          50% { opacity: 1; }
        }
        @keyframes zord-stage-in {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .zord-logo-wrap, .zord-logo-wrap img, .zord-logo-wrap svg g,
          .zord-loading-text, .zord-stage { animation: none !important; }
        }
        @media (max-height: 620px) and (orientation: landscape) {
          .zord-logo-wrap { width: min(52vh, 300px) !important; }
          .zord-loading-wrap { width: min(84vw, 400px) !important; }
          .zord-pct { font-size: 34px !important; }
          .zord-loading-text { margin-top: 6px !important; font-size: 11px !important; }
          .zord-stage { margin-top: 4px !important; font-size: 10px !important; }
          .zord-note { margin-top: 4px !important; font-size: 9px !important; }
          .zord-topline { width: min(90vw, 500px) !important; }
          .zord-steps { margin-top: 5px !important; }
        }
      `}</style>

      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 42%, rgba(120,0,18,.22) 0%, #050505 52%, #000 100%)' }} />

      <div style={{
        position: 'relative', marginBottom: 10, display: 'inline-flex', alignItems: 'center', gap: 8,
        fontSize: 9.5, fontWeight: 900, letterSpacing: '0.32em', color: 'rgba(255,255,255,.38)',
        fontFamily: 'system-ui, sans-serif', textTransform: 'uppercase',
      }}>
        <span style={{ width: 18, height: 1, background: 'rgba(255,48,72,.65)', boxShadow: '0 0 8px rgba(255,48,72,.7)' }} />
        My Zord · Anime / Manga
        <span style={{ width: 18, height: 1, background: 'rgba(255,48,72,.65)', boxShadow: '0 0 8px rgba(255,48,72,.7)' }} />
      </div>

      <div className="zord-logo-wrap" style={{ position: 'relative', width: 'min(94vw, 440px)', animation: 'zord-splash-in .5s ease-out both' }}>
        <img decoding="async" loading="eager" fetchPriority="high"
          src={logo}
          alt="My Zord"
          width={760}
          height={571}
          draggable={false}
          style={{
            display: 'block', width: '100%', height: 'auto', userSelect: 'none',
            animation: 'zord-logo-breathe 3.4s ease-in-out infinite', willChange: 'filter',
          }}
        />
        <svg
          viewBox="0 0 760 571"
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', mixBlendMode: 'screen' }}
        >
          <defs>
            <filter id="zord-ring-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="zord-head-glow" x="-250%" y="-250%" width="600%" height="600%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
          </defs>
          <g style={{ transformOrigin: '374px 311px', animation: 'zord-ring-orbit 4.6s linear infinite', willChange: 'transform' }}>
            <ellipse
              cx="374" cy="311" rx="250" ry="220" fill="none"
              stroke="rgba(255,55,75,.55)" strokeWidth="4" strokeLinecap="round"
              pathLength="100" strokeDasharray="7 9"
              style={{ animation: 'zord-ring-dash 5.6s linear infinite' }}
            />
            <ellipse
              cx="374" cy="311" rx="250" ry="220" fill="none"
              stroke="rgba(255,255,255,.92)" strokeWidth="3" strokeLinecap="round"
              pathLength="100" strokeDasharray="10 90"
              filter="url(#zord-ring-glow)"
            />
            <circle cx="624" cy="311" r="7" fill="#fff" filter="url(#zord-ring-glow)" />
          </g>
          <ellipse
            cx="374" cy="311" rx="250" ry="220" fill="none"
            stroke="#ff3048" strokeWidth="5" strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${Math.max(0.5, pct)} 100`}
            transform="rotate(-90 374 311)"
            filter="url(#zord-ring-glow)"
            style={{ transition: 'stroke-dasharray .18s linear' }}
          />
          <ellipse
            cx="374" cy="311" rx="250" ry="220" fill="none"
            stroke="rgba(255,255,255,.62)" strokeWidth="1.8" strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${Math.max(0.5, pct)} 100`}
            transform="rotate(-90 374 311)"
            style={{ transition: 'stroke-dasharray .18s linear' }}
          />
          <circle cx={ringHeadX} cy={ringHeadY} r="28" fill="#ff1f38" opacity=".42" filter="url(#zord-head-glow)" />
          <circle cx={ringHeadX} cy={ringHeadY} r="8" fill="#fff" filter="url(#zord-ring-glow)" />
          <circle cx={ringHeadX} cy={ringHeadY} r="3.5" fill="#fff" />
        </svg>
      </div>

      <div className="zord-loading-wrap" style={{ position: 'relative', width: 'min(84vw, 400px)', marginTop: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ flex: 1, height: 2, background: 'linear-gradient(90deg, rgba(255,20,45,0) 0%, rgba(255,20,45,.18) 45%, #ff2b3d 100%)', boxShadow: '0 0 12px rgba(255,35,55,.85)' }} />
          <div
            className="zord-pct"
            dir="ltr"
            style={{
              color: '#fff', fontWeight: 900, fontSize: 46, lineHeight: 1,
              fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em',
              fontFamily: 'Cairo, system-ui, sans-serif',
              textShadow: '0 0 18px rgba(255,30,50,.65), 0 0 42px rgba(220,20,60,.35)',
            }}
          >
            {pct}<span style={{ fontSize: 18, marginLeft: 2, color: 'rgba(255,255,255,.62)', fontWeight: 800 }}>%</span>
          </div>
          <div style={{ flex: 1, height: 2, background: 'linear-gradient(270deg, rgba(255,20,45,0) 0%, rgba(255,20,45,.18) 45%, #ff2b3d 100%)', boxShadow: '0 0 12px rgba(255,35,55,.85)' }} />
        </div>

        <div className="zord-progress-rail" role="progressbar" aria-valuemin={1} aria-valuemax={100}
          aria-valuenow={pct} aria-label={t('splash.loadingAria')}>
          <span className="zord-progress-fill" style={{ width: `${pct}%` }} />
          <span className="zord-progress-head" style={{ left: `${pct}%` }} />
        </div>
        <div className="zord-steps" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`zord-step${i < stageIndex ? ' is-done' : i === stageIndex ? ' is-current' : ''}`} />
          ))}
        </div>

        <div className="zord-loading-text" dir={lang === 'ar' ? 'rtl' : 'ltr'} style={{
          marginTop: 10, textAlign: 'center', color: readyNow ? 'rgba(120,255,170,.85)' : 'rgba(255,255,255,.58)',
          fontSize: 12, fontWeight: 800, letterSpacing: lang === 'ar' ? '0.12em' : '0.42em',
          fontFamily: 'system-ui, sans-serif', animation: readyNow ? 'none' : 'zord-loading-glow 2.2s ease-in-out infinite',
        }}>
          {readyNow ? (lang === 'ar' ? 'اكتمل التحميل' : 'READY') : (lang === 'ar' ? 'جارٍ التحميل' : 'LOADING...')}
        </div>

        <div className="zord-stage" key={stage} dir={dir} style={{
          marginTop: 8, display: 'flex', width: 'fit-content', marginInline: 'auto',
          alignItems: 'center', gap: 6, textAlign: 'center', color: 'rgba(255,255,255,.52)',
          fontSize: 10.5, fontWeight: 800, fontFamily: 'Cairo, system-ui, sans-serif',
          border: '1px solid rgba(255,255,255,.09)', borderRadius: 999,
          background: 'rgba(255,255,255,.035)', padding: '5px 11px',
          animation: 'zord-stage-in .35s ease-out',
        }}>
          <span style={{ width: 5, height: 5, borderRadius: 999, background: '#ff3048', boxShadow: '0 0 8px rgba(255,48,72,.9)' }} />
          {stage}{pct < 100 ? '…' : ''}
        </div>

        <div className="zord-note" dir={dir} style={{
          marginTop: 10, textAlign: 'center', color: 'rgba(255,255,255,.38)',
          fontSize: 10.5, fontWeight: 700, fontFamily: 'Cairo, system-ui, sans-serif',
        }}>
          {t('splash.new')} {splashNote(lang)}
        </div>
      </div>

      <div style={{
        position: 'absolute', bottom: 'max(16px, env(safe-area-inset-bottom))', left: 0, right: 0,
        textAlign: 'center', color: 'rgba(255,255,255,.22)', fontSize: 10,
        letterSpacing: '0.18em', fontWeight: 700, fontFamily: 'system-ui, sans-serif',
      }}>
        MY ZORD • v{APP_VERSION}
      </div>
    </motion.div>
  );
}
