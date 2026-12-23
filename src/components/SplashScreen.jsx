import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import logo from '@/assets/my-zord-ring-transparent.webp';
import { APP_VERSION, splashNote } from '../lib/releaseNotes';
import { useLang } from '../lib/i18n';

/**
 * Fast launch screen. A cold start gets one short branded beat; a reload or a
 * return from another site never reaches it (App keeps the session flag), and
 * auth pages opt out entirely. The old ring animation is replaced with a
 * light CSS progress line so first paint is not blocked by a heavy SVG.
 */
const MIN_MS = 260;
const SOFT_MAX_MS = 900;
const HARD_MAX_MS = 1800;

export default function SplashScreen({ ready = false, onDone }) {
  const { t, lang } = useLang();
  const [pct, setPct] = useState(1);
  const pctRef = useRef(1);
  const shownRef = useRef(1);
  const readyRef = useRef(ready);
  const doneRef = useRef(false);
  readyRef.current = ready;

  useEffect(() => {
    const started = performance.now();
    let raf = 0;
    const tick = (now) => {
      const elapsed = now - started;
      const canFinish = (readyRef.current && elapsed >= MIN_MS) || elapsed >= HARD_MAX_MS;
      const target = canFinish
        ? 100
        : Math.min(94, 1 + 93 * (1 - Math.exp(-elapsed / 420)));
      const next = canFinish
        ? Math.min(100, pctRef.current + Math.max(1.4, (target - pctRef.current) * 0.22))
        : Math.max(1, pctRef.current + (target - pctRef.current) * 0.18);
      pctRef.current = next;
      const display = Math.max(1, Math.floor(next));
      if (display !== shownRef.current) { shownRef.current = display; setPct(display); }
      if (pctRef.current >= 99.4 && canFinish) {
        if (shownRef.current !== 100) { shownRef.current = 100; setPct(100); }
        if (!doneRef.current) {
          doneRef.current = true;
          setTimeout(() => onDone?.(), 70);
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);

  const stage = pct < 40
    ? t('splash.stage.ui')
    : pct < 78
      ? t('splash.stage.sync')
      : pct < 100
        ? t('splash.stage.data')
        : t('splash.stage.ready');
  const readyNow = pct >= 100;

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } }}
      className="zord-splash fixed inset-0 z-[300] flex flex-col items-center justify-center overflow-hidden bg-[#050506] px-6 text-white"
      role="status"
      aria-live="polite"
      aria-label={t('splash.loadingAria')}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
    >
      <style>{`
        @keyframes zord-splash-glow {
          0%, 100% { opacity: .55; transform: scale(.98); }
          50% { opacity: 1; transform: scale(1.02); }
        }
        @keyframes zord-splash-scan {
          from { transform: translateX(-110%); }
          to { transform: translateX(410%); }
        }
      `}</style>

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(220,20,60,.22),transparent_58%),radial-gradient(circle_at_50%_100%,rgba(139,92,246,.12),transparent_55%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-500/60 to-transparent" />

      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex w-full max-w-[360px] flex-col items-center"
      >
        <div className="mb-5 flex items-center gap-2 text-[9px] font-black tracking-[0.32em] text-white/35">
          <span className="h-px w-5 bg-rose-500/60" />
          MY ZORD
          <span className="h-px w-5 bg-rose-500/60" />
        </div>

        <div className="relative w-[min(62vw,230px)]" style={{ animation: 'zord-splash-glow 2.8s ease-in-out infinite' }}>
          <img src={logo} alt="My Zord" width={760} height={571} draggable={false}
            className="block w-full select-none drop-shadow-[0_0_24px_rgba(220,20,60,.26)]" />
        </div>

        <div className="mt-6 flex w-full items-center gap-3">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/20 to-rose-400/70" />
          <span className="text-[34px] font-black leading-none tabular-nums text-white" dir="ltr">
            {pct}<span className="ms-0.5 text-[13px] font-extrabold text-white/50">%</span>
          </span>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/20 to-rose-400/70" />
        </div>

        <div className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07] ring-1 ring-inset ring-white/[0.04]">
          <div className="h-full rounded-full bg-gradient-to-r from-rose-600 via-rose-400 to-violet-400 transition-[width] duration-150"
            style={{ width: `${pct}%` }} />
          <span className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/45 to-transparent"
            style={{ animation: 'zord-splash-scan 1.4s linear infinite' }} />
        </div>

        <div className="mt-4 flex items-center gap-1.5 text-[10.5px] font-bold text-white/55">
          <span className={`h-1.5 w-1.5 rounded-full ${readyNow ? 'bg-emerald-400' : 'bg-rose-400'}`}
            style={{ boxShadow: readyNow ? '0 0 8px rgba(52,211,153,.9)' : '0 0 8px rgba(251,113,133,.9)' }} />
          {readyNow ? (lang === 'ar' ? 'اكتمل التحميل' : 'Ready') : `${stage}…`}
        </div>
        <p className="mt-1.5 line-clamp-1 text-center text-[9px] font-bold text-white/25">
          {t('splash.new')} {splashNote(lang)}
        </p>
      </motion.div>

      <span className="absolute bottom-[max(14px,env(safe-area-inset-bottom))] text-[9px] font-bold tracking-[0.2em] text-white/20">
        MY ZORD • v{APP_VERSION}
      </span>
    </motion.div>
  );
}
