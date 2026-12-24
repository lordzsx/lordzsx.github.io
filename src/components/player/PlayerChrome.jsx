/**
 * The pieces both video players share, so they look and move the same way.
 * One accent (the app's main colour) marks progress and active controls;
 * everything else stays white over the picture.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward } from 'lucide-react';

export const PLAYER_ACCENT = 'hsl(var(--primary))';
export const accentAlpha = (alpha) => `hsl(var(--primary) / ${alpha})`;

export const HUD_EASE = { duration: 0.24, ease: [0.22, 1, 0.36, 1] };
export const PANEL_SPRING = { type: 'spring', stiffness: 360, damping: 36 };

/** `tone="main"` paints playback controls in the colour the user picked. */
export function ControlButton({ label, active = false, tone = '', className = '', children, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} {...props}
      className={`flex h-10 min-w-10 flex-shrink-0 items-center justify-center gap-1.5 rounded-full px-2 text-[12px] font-bold transition-[color,background-color,transform] duration-150 hover:bg-white/15 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? 'bg-white/15 text-primary' : tone === 'main' ? 'text-primary' : 'text-white'} ${className}`}>
      {children}
    </button>
  );
}

export function JumpIcon({ forward = false, seconds = 10, size = 24 }) {
  const Icon = forward ? RotateCw : RotateCcw;
  return (
    <span className="relative grid place-items-center">
      <Icon size={size} strokeWidth={1.9} />
      <span className="absolute font-black leading-none tabular-nums" style={{ fontSize: size * 0.33 }}>{seconds}</span>
    </span>
  );
}

/** My Zord mark over the picture or the page: the logo's Z in the viewer's colour, then the name. */
export function ZordMark({ className = '', light = false, small = false, quiet = false }) {
  return (
    <span aria-hidden="true" dir="ltr" className={`pointer-events-none select-none ${className}`}>
      <span className={`flex items-center transition-opacity duration-500 ${small ? 'gap-1' : 'gap-1.5'} ${quiet ? 'opacity-50' : 'opacity-80'} ${light ? 'text-black' : 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.7)]'}`}>
        <svg viewBox="0 0 24 24" className={`text-primary ${small ? 'h-[17px] w-[17px]' : 'h-6 w-6'}`}>
          <path d="M5 2.5h18L10.6 16.6H21L17.6 21.5H1L13.4 7.4H3z" fill="currentColor" />
        </svg>
        <span className={`leading-none tracking-tight ${small ? 'text-[13px]' : 'text-[18px]'}`}>
          <span className="font-medium">My</span><span className="font-black">Zord</span>
        </span>
      </span>
    </span>
  );
}

const ROUND = 'grid flex-shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60';

/** Touch layout: the playback buttons sit in the middle of the picture, under the thumbs. */
export function CenterTransport({ show, busy = false, playing, compact = false, raised = false, labels, onToggle, onBack, onForward, onPrev = null, onNext = null }) {
  const side = `${ROUND} ${compact ? 'h-11 w-11' : 'h-12 w-12'} bg-black/50 text-primary`;
  const press = { whileTap: { scale: 0.86 }, transition: { type: 'spring', stiffness: 520, damping: 26 } };
  return (
    <AnimatePresence>
      {show && (
        <motion.div dir="ltr" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={HUD_EASE}
          className={`pointer-events-none absolute inset-x-0 z-[21] flex items-center justify-center ${raised ? 'bottom-[26%] top-0' : 'inset-y-0'} ${compact ? 'gap-2.5' : 'gap-4'} [&>*]:pointer-events-auto`}>
          {onPrev && <motion.button type="button" {...press} onClick={onPrev} aria-label={labels.prev} className={side}><SkipBack size={20} fill="currentColor" /></motion.button>}
          <motion.button type="button" {...press} onClick={onBack} aria-label={labels.back} className={side}><JumpIcon size={compact ? 24 : 26} /></motion.button>
          <motion.button type="button" {...press} onClick={onToggle} aria-label={playing ? labels.pause : labels.play}
            className={`${ROUND} ${compact ? 'h-14 w-14' : 'h-[72px] w-[72px]'} bg-primary text-primary-foreground shadow-[0_8px_30px_rgba(0,0,0,.45)] transition-opacity ${busy ? '!pointer-events-none opacity-0' : ''}`}>
            <PlayPauseIcon playing={playing} size={compact ? 26 : 32} />
          </motion.button>
          <motion.button type="button" {...press} onClick={onForward} aria-label={labels.forward} className={side}><JumpIcon forward size={compact ? 24 : 26} /></motion.button>
          {onNext && <motion.button type="button" {...press} onClick={onNext} aria-label={labels.next} className={side}><SkipForward size={20} fill="currentColor" /></motion.button>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Play and pause turn into each other instead of swapping. */
export function PlayPauseIcon({ playing, size = 28 }) {
  return (
    <span className="relative grid place-items-center" style={{ width: size, height: size }}>
      <AnimatePresence initial={false}>
        <motion.span key={playing ? 'pause' : 'play'} className="absolute inset-0 grid place-items-center"
          initial={{ opacity: 0, scale: 0.5, rotate: playing ? -45 : 45 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.5, rotate: playing ? 45 : -45 }}
          transition={{ duration: 0.18 }}>
          {playing
            ? <Pause size={size} fill="currentColor" strokeWidth={0} />
            : <Play size={size} fill="currentColor" strokeWidth={0} className="translate-x-[6%]" />}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function CenterPlay({ show, onClick, label }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.button type="button" onClick={onClick} aria-label={label}
          initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.25 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }} whileTap={{ scale: 0.9 }}
          className="absolute inset-0 z-[12] m-auto grid h-[72px] w-[72px] place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_10px_40px_rgba(0,0,0,.5)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 sm:h-20 sm:w-20">
          <Play size={32} fill="currentColor" strokeWidth={0} className="translate-x-[2px]" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/**
 * Timeline. A real range input lies on top, so dragging, arrow keys and
 * screen readers work; the hover bubble shows where a click would land.
 */
export function SeekBar({ now = 0, total = 0, buffered = 0, marks = [], format, label, onSeek, onStart }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const pct = total > 0 ? Math.max(0, Math.min(100, (now / total) * 100)) : 0;
  const max = Math.max(1, total);
  const track = (e) => {
    if (e.pointerType === 'touch' && !e.buttons) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect?.width) return;
    setHover(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
  };
  return (
    <div ref={ref} dir="ltr" className="group/seek relative flex h-7 items-center" onPointerMove={track} onPointerDown={track}
      onPointerUp={(e) => { if (e.pointerType === 'touch') setHover(null); }} onPointerLeave={() => setHover(null)} onPointerCancel={() => setHover(null)}>
      <div className="relative h-1 w-full transition-[height] duration-150 group-hover/seek:h-1.5 group-active/seek:h-2">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-white/25">
          <div className="absolute inset-y-0 left-0 bg-white/30 transition-[width] duration-300" style={{ width: `${Math.max(pct, buffered)}%` }} />
          {hover != null && <div className="absolute inset-y-0 left-0 bg-white/25" style={{ width: `${hover * 100}%` }} />}
          <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${pct}%` }} />
          {total > 0 && marks.filter((at) => at > 0 && at < total).map((at) => (
            <span key={at} className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-black/80" style={{ left: `${(at / total) * 100}%` }} />
          ))}
        </div>
        <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-[0_1px_6px_rgba(0,0,0,.6)] transition-transform duration-150 group-active/seek:scale-125 [@media(hover:hover)]:scale-0 [@media(hover:hover)]:group-hover/seek:scale-100 [@media(hover:hover)]:group-focus-within/seek:scale-100"
          style={{ left: `${pct}%` }} />
      </div>
      {hover != null && total > 0 && (
        <span className="pointer-events-none absolute bottom-full mb-1 -translate-x-1/2 rounded-md bg-black/85 px-2 py-1 text-[12px] font-bold tabular-nums text-white"
          style={{ left: `clamp(26px, ${hover * 100}%, calc(100% - 26px))` }}>{format(hover * total)}</span>
      )}
      <input type="range" min={0} max={max} step={0.1} value={Math.min(now, max)} aria-label={label}
        aria-valuetext={`${format(now)} / ${format(total)}`}
        onPointerDown={onStart} onChange={(e) => onSeek(Number(e.target.value))}
        className="absolute inset-0 h-full w-full cursor-pointer touch-none opacity-0" />
    </div>
  );
}

/** Seconds jumped, on the side that was tapped, with a wash that spreads from the edge. */
export function SeekRipple({ fx, preview = null }) {
  const left = fx?.side === 'left';
  const Chevron = left ? ChevronLeft : ChevronRight;
  return (
    <AnimatePresence>
      {fx && (
        <motion.div key={fx.side} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
          className={`pointer-events-none absolute inset-y-0 z-[15] flex w-[38%] items-center justify-center overflow-hidden text-white ${left ? 'left-0' : 'right-0'}`}>
          <motion.span key={fx.total} initial={{ scale: 0.6, opacity: 0.9 }} animate={{ scale: 1, opacity: 0.55 }} transition={{ duration: 0.35, ease: 'easeOut' }}
            className={`absolute inset-y-[-25%] w-full bg-white/20 ${left ? 'left-0 origin-left rounded-r-[100%]' : 'right-0 origin-right rounded-l-[100%]'}`} />
          <span className="relative flex flex-col items-center gap-1 drop-shadow-[0_1px_6px_rgba(0,0,0,.7)]">
            {preview && <img src={preview} alt="" className="mb-1 w-28 rounded-lg object-cover" />}
            <motion.span key={fx.total} className="flex" initial={{ x: left ? 10 : -10, opacity: 0.3 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.25 }}>
              <Chevron size={26} strokeWidth={3} className="-mx-2" /><Chevron size={26} strokeWidth={3} className="-mx-2 opacity-60" />
            </motion.span>
            <span className="text-sm font-black tabular-nums" dir="ltr">{fx.total > 0 ? '+' : '−'}{Math.abs(fx.total)}</span>
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Volume or brightness while it changes. */
export function LevelMeter({ hud, icon: Icon }) {
  return (
    <AnimatePresence>
      {hud && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={HUD_EASE} dir="ltr"
          className="pointer-events-none absolute inset-x-0 top-16 z-30 mx-auto flex w-52 items-center gap-2.5 rounded-full bg-black/75 px-3.5 py-2.5 text-white">
          <Icon size={17} className="flex-shrink-0" />
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.value * 100)))}%` }} />
          </span>
          <span className="w-9 text-end text-[12px] font-bold tabular-nums">{hud.label ?? Math.round(hud.value * 100)}%</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Ring({ size = 60 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="animate-spin text-primary [animation-duration:900ms]" aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="none" stroke="#888" strokeOpacity=".35" strokeWidth="4" />
      <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="38 126" />
    </svg>
  );
}

/** `text` while an episode opens; a bare ring while it only catches up. */
export function PlayerLoader({ text = '', poster = '', dir, light = false }) {
  // A short pause to refill should not flash a spinner.
  const [visible, setVisible] = useState(!!text);
  useEffect(() => {
    if (text) { setVisible(true); return undefined; }
    const timer = setTimeout(() => setVisible(true), 350);
    return () => clearTimeout(timer);
  }, [text]);
  if (!visible) return null;
  return (
    <div className={`pointer-events-none absolute inset-0 z-[11] flex flex-col items-center justify-center gap-4 ${text && !light ? 'bg-black' : ''}`} role="status" dir={dir}>
      {text && poster && <img src={poster} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl" />}
      <span className="relative"><Ring /></span>
      {text && <p className={`relative text-[13px] font-bold ${light ? 'text-black/70' : 'text-white/85'}`}>{text}</p>}
    </div>
  );
}

/** Seconds left before the next episode, drawn as a closing ring. */
export function CountdownRing({ left, total }) {
  const length = 2 * Math.PI * 16;
  return (
    <span className="relative mx-auto grid h-20 w-20 place-items-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90 text-primary" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="none" stroke="white" strokeOpacity=".15" strokeWidth="2.5" />
        <circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
          strokeDasharray={length} strokeDashoffset={length * (1 - Math.max(0, left) / total)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
      </svg>
      <span className="text-2xl font-black tabular-nums text-white">{Math.max(0, left)}</span>
    </span>
  );
}
