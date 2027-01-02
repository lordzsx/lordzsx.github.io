/**
 * The pieces both video players share, so they look and move the same way.
 * One accent (the app's main colour) marks progress and active controls;
 * everything else stays white over the picture.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Camera, ChevronLeft, ChevronRight, List, Maximize, Minimize, Pause, Play, Settings, SkipBack, SkipForward } from 'lucide-react';
import { ZSpinner } from '@/components/LogoLoader';

export const PLAYER_ACCENT = 'hsl(var(--primary))';
export const accentAlpha = (alpha) => `hsl(var(--primary) / ${alpha})`;

export const HUD_EASE = { duration: 0.24, ease: [0.22, 1, 0.36, 1] };
export const PANEL_SPRING = { type: 'spring', stiffness: 360, damping: 36 };

/** A bare icon: playback in the viewer's colour, the rest white, no plate behind it. */
export function BarButton({ label, accent = false, active = false, className = '', children, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} {...props}
      className={`grid h-11 w-11 flex-shrink-0 place-items-center rounded-full transition-[color,background-color,opacity,transform] duration-150 active:scale-90 disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [@media(hover:hover)]:hover:bg-white/10 ${accent || active ? 'text-primary' : 'text-white'} ${className}`}>
      {children}
    </button>
  );
}

// No dark plate behind the controls: each icon and word carries its own thin
// shadow, so it still reads over a white scene.
const OVER_PICTURE = '[&_svg]:[filter:drop-shadow(0_0_1px_rgba(0,0,0,.9))_drop-shadow(0_1px_3px_rgba(0,0,0,.65))] [text-shadow:0_0_2px_rgba(0,0,0,.95),0_1px_5px_rgba(0,0,0,.8)]';

/** Back in the viewer's colour, the work and its episode, then settings. */
export function PlayerTopBar({ title, subtitle = '', labels, onBack = null, onSettings, settingsOpen = false }) {
  return (
    <div dir="ltr" className={`flex items-center gap-1.5 sm:gap-3 ${OVER_PICTURE}`}>
      {onBack && <BarButton accent label={labels.back} onClick={onBack}><ArrowLeft size={27} strokeWidth={2.2} /></BarButton>}
      <div className={`min-w-0 flex-1 text-left ${onBack ? '' : 'ps-3'}`}>
        <p className="truncate text-[15px] font-bold leading-tight text-white sm:text-[17px]"><bdi>{title}</bdi></p>
        {subtitle && <p className="mt-0.5 truncate text-[12px] leading-tight text-white/90 sm:text-[13px]"><bdi>{subtitle}</bdi></p>}
      </div>
      <BarButton label={labels.settings} active={settingsOpen} aria-pressed={settingsOpen} onClick={onSettings}>
        <Settings size={24} strokeWidth={1.9} className={`transition-transform duration-300 ${settingsOpen ? 'rotate-90' : ''}`} />
      </BarButton>
    </div>
  );
}

/**
 * One row when there is room: play, previous, next, time, timeline, picture,
 * episodes, full screen. A narrow player lifts the timeline onto its own row.
 */
export function PlayerBar({
  wide, playing, now, total, buffered, marks = [], format, labels, onToggle, onSeek, onSeekStart,
  onPrev = null, onNext = null, onNextAux = undefined, onShot, shotBusy = false, onEpisodes = null, episodesOpen = false, fullscreen, onFullscreen, disabled = false,
}) {
  const seek = <SeekBar now={now} total={total} buffered={buffered} marks={marks} format={format} label={labels.progress} onSeek={onSeek} onStart={onSeekStart} />;
  const clock = 'flex-shrink-0 text-[13px] font-semibold tabular-nums text-white';
  return (
    <div dir="ltr" className={OVER_PICTURE}>
      {!wide && (
        <div className="flex items-center gap-3 px-2">
          <span className={clock}>{format(now)}</span>
          <div className="min-w-0 flex-1">{seek}</div>
          <span className={clock}>{format(total)}</span>
        </div>
      )}
      <div className={`flex items-center ${wide ? 'gap-1 lg:gap-2.5' : 'gap-1'}`}>
        <BarButton accent label={playing ? labels.pause : labels.play} onClick={onToggle}><PlayPauseIcon playing={playing} size={30} /></BarButton>
        <BarButton accent label={labels.prev} disabled={!onPrev} onClick={onPrev || undefined}><SkipBack size={25} fill="currentColor" strokeWidth={2} /></BarButton>
        <BarButton accent label={labels.next} disabled={!onNext} onClick={onNext || undefined} onAuxClick={onNextAux}><SkipForward size={25} fill="currentColor" strokeWidth={2} /></BarButton>
        {wide ? (
          <>
            <span className={`${clock} mx-2 lg:text-[15px]`}>{format(now)} / {format(total)}</span>
            <div className="mx-2 min-w-0 flex-1">{seek}</div>
          </>
        ) : <span className="flex-1" />}
        <BarButton label={labels.shot} disabled={disabled || shotBusy} onClick={onShot}><Camera size={24} strokeWidth={1.9} className={shotBusy ? 'animate-pulse' : ''} /></BarButton>
        {onEpisodes && <BarButton label={labels.episodes} active={episodesOpen} aria-pressed={episodesOpen} onClick={onEpisodes}><List size={25} strokeWidth={1.9} /></BarButton>}
        <BarButton label={labels.fullscreen} onClick={onFullscreen}>
          {fullscreen ? <Minimize size={24} strokeWidth={2} /> : <Maximize size={24} strokeWidth={2} />}
        </BarButton>
      </div>
    </div>
  );
}

/** A blink of light that says the picture was taken; it is never in the picture. */
export function ShotFlash({ shot }) {
  if (!shot) return null;
  return (
    <motion.span key={shot} aria-hidden="true" initial={{ opacity: 0.7 }} animate={{ opacity: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }}
      className="pointer-events-none absolute inset-0 z-[14] bg-white" />
  );
}

/** My Zord mark over the picture or the page: the logo's Z in the viewer's colour, then the name. */
export function ZordMark({ className = '', small = false, quiet = false }) {
  // A badge with the Z in the viewer's colour, readable over any picture or page.
  return (
    <span aria-hidden="true" dir="ltr" className={`pointer-events-none select-none ${className}`}>
      <span className={`flex items-center rounded-full border border-white/10 bg-black/55 transition-opacity duration-500 ${small ? 'gap-1 p-0.5 pe-2' : 'gap-1.5 p-1 pe-3'} ${quiet ? 'opacity-60' : 'opacity-90'}`}>
        <span className={`grid place-items-center rounded-full bg-primary ${small ? 'h-5 w-5' : 'h-7 w-7'}`}>
          <svg viewBox="0 0 24 24" className={`text-primary-foreground ${small ? 'h-3 w-3' : 'h-4 w-4'}`}>
            <path d="M5 2.5h18L10.6 16.6H21L17.6 21.5H1L13.4 7.4H3z" fill="currentColor" />
          </svg>
        </span>
        <span className={`font-black uppercase leading-none tracking-[0.18em] text-white ${small ? 'text-[9px]' : 'text-[11px]'}`}>Zord</span>
      </span>
    </span>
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

/**
 * Timeline. A real range input lies on top, so dragging, arrow keys and
 * screen readers work; the hover bubble shows where a click would land.
 */
export function SeekBar({ now = 0, total = 0, buffered = 0, marks = [], format, label, onSeek, onStart }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const pct = total > 0 ? Math.max(0, Math.min(100, (now / total) * 100)) : 0;
  const max = Math.max(1, total);
  // A finger that moves up or down is leaving full screen, not seeking: wait to see which way it goes.
  const touch = useRef(null);
  const down = (e) => {
    touch.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, way: '', value: null } : null;
    onStart?.(e);
  };
  const move = (e) => {
    const g = touch.current;
    if (!g || g.way) return;
    const dx = Math.abs(e.clientX - g.x); const dy = Math.abs(e.clientY - g.y);
    if (dy > 10 && dy > dx) g.way = 'away';
    else if (dx > 10) { g.way = 'seek'; if (g.value != null) onSeek(g.value); }
  };
  const up = () => { const g = touch.current; if (g && !g.way && g.value != null) onSeek(g.value); touch.current = null; };
  const change = (value) => {
    const g = touch.current;
    if (!g || g.way === 'seek') onSeek(value); else if (!g.way) g.value = value;
  };
  const track = (e) => {
    if (e.pointerType === 'touch' && !e.buttons) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect?.width) return;
    setHover(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
  };
  return (
    <div ref={ref} dir="ltr" className="player-seek group/seek relative flex h-7 items-center" onPointerMove={track} onPointerDown={track}
      onPointerUp={(e) => { if (e.pointerType === 'touch') setHover(null); }} onPointerLeave={() => setHover(null)} onPointerCancel={() => setHover(null)}>
      <div className="relative h-1.5 w-full transition-[height] duration-150 group-active/seek:h-2">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-white/35 shadow-[0_0_3px_rgba(0,0,0,.7)]">
          <div className="absolute inset-y-0 left-0 bg-white/30 transition-[width] duration-300" style={{ width: `${Math.max(pct, buffered)}%` }} />
          {hover != null && <div className="absolute inset-y-0 left-0 bg-white/25" style={{ width: `${hover * 100}%` }} />}
          <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${pct}%` }} />
          {total > 0 && marks.filter((at) => at > 0 && at < total).map((at) => (
            <span key={at} className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-black/80" style={{ left: `${(at / total) * 100}%` }} />
          ))}
        </div>
        <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-[0_1px_6px_rgba(0,0,0,.6)] transition-transform duration-150 group-hover/seek:scale-110 group-active/seek:scale-125"
          style={{ left: `${pct}%` }} />
      </div>
      {hover != null && total > 0 && (
        <span className="pointer-events-none absolute bottom-full mb-1 -translate-x-1/2 rounded-md bg-black/85 px-2 py-1 text-[12px] font-bold tabular-nums text-white"
          style={{ left: `clamp(26px, ${hover * 100}%, calc(100% - 26px))` }}>{format(hover * total)}</span>
      )}
      <input type="range" min={0} max={max} step={0.1} value={Math.min(now, max)} aria-label={label}
        aria-valuetext={`${format(now)} / ${format(total)}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { touch.current = null; }} onChange={(e) => change(Number(e.target.value))}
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
  const pct = hud ? Math.max(0, Math.min(100, Math.round(hud.value * 100))) : 0;
  const side = hud?.kind === 'volume' ? 'right-[max(20px,env(safe-area-inset-right))]' : 'left-[max(20px,env(safe-area-inset-left))]';
  return (
    <AnimatePresence>
      {hud && (
        <motion.div key={hud.kind} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={HUD_EASE} dir="ltr"
          className={`pointer-events-none absolute inset-y-0 ${side} z-30 my-auto flex h-[min(60%,220px)] w-11 flex-col items-center gap-2 rounded-full bg-black/75 py-3 text-white`}>
          <span className="text-[11px] font-bold tabular-nums">{pct}%</span>
          <span className="relative w-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
            <span className="absolute inset-x-0 bottom-0 rounded-full bg-primary" style={{ height: `${pct}%` }} />
          </span>
          <Icon size={17} className="flex-shrink-0" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** `text` while an episode opens; a bare ring while it only catches up. */
export function PlayerLoader({ text = '', note = '', poster = '', dir, light = false }) {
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
      <span className="relative"><ZSpinner size={text ? 58 : 46} /></span>
      {text && <p className={`relative text-[13px] font-bold ${light ? 'text-black/70' : 'text-white/85'}`}>{text}</p>}
      {note && <p className="relative max-w-[80%] rounded-full bg-black/70 px-4 py-2 text-center text-[13px] font-bold text-white">{note}</p>}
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

// In full screen, a swipe from the lower part of the screen upwards leaves the episode's full screen.
if (typeof document !== 'undefined') {
  let from = null;
  document.addEventListener('pointerdown', (e) => {
    const full = document.fullscreenElement || document.querySelector('.zord-app-full');
    from = e.pointerType === 'touch' && full && (full.matches('video') || full.querySelector('video, iframe')) && e.clientY > window.innerHeight * 0.65 ? { x: e.clientX, y: e.clientY } : null;
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!from) return;
    const up = from.y - e.clientY;
    if (up < 80 || up < Math.abs(e.clientX - from.x) * 1.5) return;
    from = null;
    try { window.screen.orientation?.unlock?.(); } catch { /* not locked */ }
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else window.history.back(); // the app's own full screen closes with Back
  }, true);
}
