import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Launch screen shown on every app start: a ring that fills from 1% to 100%
 * while a glowing light travels around it. The count follows real readiness:
 * it eases towards ~90% while the app boots and only completes once the app
 * reports it is ready (or after a safety cap), then calls onDone.
 */
const SIZE = 168;
const STROKE = 6;
const R = (SIZE - STROKE) / 2 - 6;
const C = 2 * Math.PI * R;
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
      const target = canFinish ? 100 : Math.min(90, 1 + 89 * (1 - Math.exp(-el / 700)));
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const offset = C * (1 - pct / 100);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4, ease: 'easeInOut' } }}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: '#000', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22 }}
      role="progressbar" aria-valuemin={1} aria-valuemax={100} aria-valuenow={pct} aria-label="جاري التحميل"
    >
      <style>{`
        @keyframes zord-orbit { to { transform: rotate(360deg); } }
        @keyframes zord-breathe { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
      `}</style>
      <div style={{ position: 'relative', width: SIZE, height: SIZE }}>
        {/* soft glow behind the ring */}
        <div style={{ position: 'absolute', inset: 14, borderRadius: '50%', background: 'radial-gradient(circle, rgba(220,20,60,0.18), transparent 70%)', animation: 'zord-breathe 2.2s ease-in-out infinite' }} />
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
          <defs>
            <linearGradient id="zord-ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff7a1a" />
              <stop offset="100%" stopColor="#dc143c" />
            </linearGradient>
          </defs>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={STROKE} />
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="url(#zord-ring)" strokeWidth={STROKE} strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={offset} style={{ filter: 'drop-shadow(0 0 6px rgba(255,90,40,0.7))' }} />
        </svg>
        {/* the light that travels around the ring */}
        <div style={{ position: 'absolute', inset: 0, animation: 'zord-orbit 1.4s linear infinite' }}>
          <div style={{
            position: 'absolute', left: '50%', top: STROKE / 2 + 6 - 7, width: 14, height: 14, marginLeft: -7, borderRadius: '50%',
            background: 'radial-gradient(circle, #fff 0%, #ffb37a 35%, rgba(255,80,40,0) 70%)',
            boxShadow: '0 0 18px 6px rgba(255,90,40,0.75), 0 0 40px 12px rgba(220,20,60,0.45)',
          }} />
          <div style={{
            position: 'absolute', inset: STROKE / 2 + 6 - 1, borderRadius: '50%',
            background: 'conic-gradient(from -40deg, transparent 0deg, rgba(255,120,60,0.0) 300deg, rgba(255,140,80,0.55) 355deg, transparent 360deg)',
            WebkitMask: `radial-gradient(farthest-side, transparent calc(100% - ${STROKE + 2}px), #000 calc(100% - ${STROKE + 1}px))`,
            mask: `radial-gradient(farthest-side, transparent calc(100% - ${STROKE + 2}px), #000 calc(100% - ${STROKE + 1}px))`,
          }} />
        </div>
        <div dir="ltr" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 900, fontSize: 34, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em', fontFamily: 'Cairo, system-ui, sans-serif' }}>
          {pct}<span style={{ fontSize: 18, marginTop: 8, marginLeft: 2, color: 'rgba(255,255,255,0.6)' }}>%</span>
        </div>
      </div>
      <div style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13, fontWeight: 800, letterSpacing: '0.35em', fontFamily: 'system-ui, sans-serif' }}>
        MY <span style={{ color: '#dc143c' }}>ZORD</span>
      </div>
    </motion.div>
  );
}
