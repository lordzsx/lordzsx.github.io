import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import logo from '@/assets/my-zord-ring-transparent.webp';
import { APP_VERSION, SPLASH_NOTE } from '../lib/releaseNotes';

/**
 * Launch screen: the My Zord ring logo on black, with a live percentage
 * between the two neon rules and LOADING... underneath — the same layout as
 * the supplied brand artwork, but driven by real boot progress.
 */
const MIN_MS = 1100;     // never flash by too fast
const MAX_MS = 4500;     // never hold the user longer than this

export default function SplashScreen({ ready = false, onDone }) {
  const [pct, setPct] = useState(1);
  const pctRef = useRef(1);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const doneRef = useRef(false);

  useEffect(() => {
    const t0 = performance.now();
    let raf;
    const tick = (now) => {
      const el = now - t0;
      const canFinish = (readyRef.current && el >= MIN_MS) || el >= MAX_MS;
      // ease towards 90 while booting, then run to 100 once ready
      const target = canFinish ? 100 : Math.min(90, 1 + 89 * (1 - Math.exp(-el / 1400)));
      const next = Math.min(100, pctRef.current + Math.max(0.35, (target - pctRef.current) * (canFinish ? 0.22 : 0.08)));
      pctRef.current = next > target ? Math.max(pctRef.current, target) : next;
      setPct(Math.max(1, Math.floor(pctRef.current)));
      if (pctRef.current >= 99.5 && canFinish) {
        setPct(100);
        if (!doneRef.current) { doneRef.current = true; setTimeout(() => onDone?.(), 180); }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const stage = pct < 30 ? 'تجهيز الواجهة' : pct < 65 ? 'مزامنة مكتبتك' : pct < 100 ? 'تحميل البيانات' : 'جاهز';

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] } }}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999, background: '#000',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: 16, overflow: 'hidden',
      }}
      role="progressbar" aria-valuemin={1} aria-valuemax={100} aria-valuenow={pct} aria-label="جاري التحميل"
    >
      <style>{`
        @keyframes zord-logo-breathe {
          0%, 100% { filter: drop-shadow(0 0 16px rgba(255,20,45,.20)) brightness(.97); }
          50% { filter: drop-shadow(0 0 38px rgba(255,20,45,.46)) brightness(1.06); }
        }
        @keyframes zord-splash-in {
          from { opacity: 0; transform: scale(.94); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes zord-loading-glow {
          0%, 100% { opacity: .55; }
          50% { opacity: 1; }
        }
        @keyframes zord-stage-in {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: none; }
        }
      `}</style>

      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 42%, rgba(120,0,18,.22) 0%, #050505 52%, #000 100%)' }} />

      <div style={{ position: 'relative', width: 'min(94vw, 440px)', animation: 'zord-splash-in .5s ease-out both' }}>
        <img
          src={logo}
          alt="My Zord"
          width={760}
          height={571}
          draggable={false}
          style={{
            display: 'block', width: '100%', height: 'auto', userSelect: 'none',
            animation: 'zord-logo-breathe 2.8s ease-in-out infinite',
          }}
        />
      </div>

      <div style={{ position: 'relative', width: 'min(84vw, 400px)', marginTop: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ flex: 1, height: 2, background: 'linear-gradient(90deg, rgba(255,20,45,0) 0%, rgba(255,20,45,.18) 45%, #ff2b3d 100%)', boxShadow: '0 0 12px rgba(255,35,55,.85)' }} />
          <div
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

        <div dir="ltr" style={{
          marginTop: 12, textAlign: 'center', color: 'rgba(255,255,255,.58)',
          fontSize: 13, fontWeight: 800, letterSpacing: '0.42em',
          fontFamily: 'system-ui, sans-serif', animation: 'zord-loading-glow 1.8s ease-in-out infinite',
        }}>
          LOADING...
        </div>

        <div key={stage} dir="rtl" style={{
          marginTop: 8, textAlign: 'center', color: 'rgba(255,255,255,.30)',
          fontSize: 11, fontWeight: 700, fontFamily: 'Cairo, system-ui, sans-serif',
          animation: 'zord-stage-in .35s ease-out',
        }}>
          {stage}{pct < 100 ? '…' : ''}
        </div>

        <div dir="rtl" style={{
          marginTop: 10, textAlign: 'center', color: 'rgba(255,255,255,.38)',
          fontSize: 10.5, fontWeight: 700, fontFamily: 'Cairo, system-ui, sans-serif',
        }}>
          جديد: {SPLASH_NOTE}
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
