import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Launch screen shown on every app start: a ring that fills from 1% to 100%
 * while a glowing light travels around it. The count follows real readiness:
 * it eases towards ~90% while the app boots and only completes once the app
 * reports it is ready (or after a safety cap), then calls onDone.
 */
const SIZE = 196;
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
  const stage = pct < 30 ? 'تجهيز الواجهة' : pct < 65 ? 'مزامنة مكتبتك' : pct < 100 ? 'تحميل آخر الإصدارات' : 'جاهز';
  const TICKS = 60;

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } }}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'radial-gradient(ellipse at 50% 42%, #1a0508 0%, #050505 55%, #000 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 26, overflow: 'hidden' }}
      role="progressbar" aria-valuemin={1} aria-valuemax={100} aria-valuenow={pct} aria-label="جاري التحميل"
    >
      <style>{`
        @keyframes zord-orbit { to { transform: rotate(360deg); } }
        @keyframes zord-orbit-rev { to { transform: rotate(-360deg); } }
        @keyframes zord-breathe { 0%,100% { opacity: .5; transform: scale(.96) } 50% { opacity: 1; transform: scale(1.04) } }
        @keyframes zord-rise { 0% { transform: translateY(0); opacity: 0 } 15% { opacity: .7 } 100% { transform: translateY(-46vh); opacity: 0 } }
        @keyframes zord-fade { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
      `}</style>

      {/* drifting embers */}
      {Array.from({ length: 14 }).map((_, i) => (
        <span key={i} style={{
          position: 'absolute', bottom: -10, left: `${(i * 71) % 100}%`, width: 2 + (i % 3), height: 2 + (i % 3), borderRadius: '50%',
          background: i % 2 ? '#ff7a1a' : '#dc143c', boxShadow: '0 0 8px 2px rgba(255,90,40,.5)',
          animation: `zord-rise ${5 + (i % 5)}s linear ${(i * 0.37) % 4}s infinite`,
        }} />
      ))}

      <div style={{ position: 'relative', width: SIZE, height: SIZE }}>
        {/* soft glow behind the ring */}
        <div style={{ position: 'absolute', inset: 6, borderRadius: '50%', background: 'radial-gradient(circle, rgba(220,20,60,0.28), transparent 68%)', animation: 'zord-breathe 2.4s ease-in-out infinite' }} />

        {/* outer tick dial — ticks light up with the progress */}
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: 'absolute', inset: 0 }}>
          {Array.from({ length: TICKS }).map((_, i) => {
            const a = (i / TICKS) * Math.PI * 2 - Math.PI / 2;
            const r1 = SIZE / 2 - 1, r2 = SIZE / 2 - (i % 5 === 0 ? 7 : 4);
            const lit = i / TICKS < pct / 100;
            return <line key={i} x1={SIZE / 2 + r1 * Math.cos(a)} y1={SIZE / 2 + r1 * Math.sin(a)} x2={SIZE / 2 + r2 * Math.cos(a)} y2={SIZE / 2 + r2 * Math.sin(a)}
              stroke={lit ? '#ff6a3d' : 'rgba(255,255,255,0.10)'} strokeWidth={i % 5 === 0 ? 1.6 : 1} strokeLinecap="round" />;
          })}
        </svg>

        {/* progress ring */}
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
          <defs>
            <linearGradient id="zord-ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffb347" />
              <stop offset="50%" stopColor="#ff5a28" />
              <stop offset="100%" stopColor="#dc143c" />
            </linearGradient>
          </defs>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={STROKE} />
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="url(#zord-ring)" strokeWidth={STROKE} strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={offset} style={{ filter: 'drop-shadow(0 0 7px rgba(255,90,40,0.75))' }} />
        </svg>

        {/* inner dashed ring turning the other way */}
        <div style={{ position: 'absolute', inset: STROKE + 22, borderRadius: '50%', border: '1px dashed rgba(255,255,255,0.12)', animation: 'zord-orbit-rev 9s linear infinite' }} />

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

        {/* logo + percent in the middle */}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <img src="/my-zord-logo-160.jpg" alt="" width={46} height={46} style={{ borderRadius: 14, boxShadow: '0 0 0 1px rgba(255,255,255,.08), 0 6px 24px rgba(220,20,60,.35)' }} />
          <div dir="ltr" style={{ color: '#fff', fontWeight: 900, fontSize: 28, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em', fontFamily: 'Cairo, system-ui, sans-serif' }}>
            {pct}<span style={{ fontSize: 14, marginLeft: 2, color: 'rgba(255,255,255,0.55)' }}>%</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14, fontWeight: 900, letterSpacing: '0.38em', fontFamily: 'system-ui, sans-serif' }}>
          MY <span style={{ color: '#ff3b4f' }}>ZORD</span>
        </div>
        <div key={stage} dir="rtl" style={{ color: 'rgba(255,255,255,0.45)', fontSize: 11.5, fontWeight: 700, fontFamily: 'Cairo, system-ui, sans-serif', animation: 'zord-fade .35s ease-out' }}>
          {stage}{pct < 100 ? '…' : ''}
        </div>
      </div>
    </motion.div>
  );
}
