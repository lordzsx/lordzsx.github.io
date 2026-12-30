import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Check, ExternalLink, Play, Tag, X } from 'lucide-react';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useBackClose } from '@/hooks/useBackClose';

/**
 * Which episode layout fits the space the section really has. Measuring the
 * section (not the window) keeps the right layout beside the app sidebar too.
 */
export function useEpisodeLayout() {
  const ref = useRef(null);
  const [layout, setLayout] = useState('phone');
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width) setLayout(width >= 880 ? 'desktop' : width >= 600 ? 'tablet' : 'phone');
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, layout];
}

export function EpisodeStill({ n, thumb, fallback, seen = false, className = '' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [thumb, fallback]);
  const source = !failed ? (thumb || fallback) : (thumb ? fallback : null);
  // Without a real still, crop the poster differently for every episode.
  const position = `${14 + ((n * 37) % 72)}% ${18 + ((n * 53) % 64)}%`;
  return (
    <span className={`relative block overflow-hidden bg-muted ${className}`}>
      <span className="absolute inset-0 grid place-items-center text-2xl font-black tabular-nums text-foreground/15">{n}</span>
      {source && (
        <img
          src={source} alt="" loading="lazy" decoding="async"
          onError={() => setFailed(true)}
          style={source === fallback ? { objectPosition: position } : undefined}
          className={`absolute inset-0 h-full w-full object-cover ${seen ? 'opacity-45' : ''}`}
        />
      )}
    </span>
  );
}

function WatchedButton({ ep, className = '' }) {
  return (
    <button type="button" onClick={ep.onToggle} aria-label={ep.watchedLabel} aria-pressed={ep.seen} title={ep.watchedLabel}
      className={`grid flex-shrink-0 place-items-center rounded-full border transition-colors ${
        ep.seen ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/25 text-foreground/35 hover:border-primary hover:text-primary'
      } ${className}`}>
      <Check size={14} strokeWidth={3} />
    </button>
  );
}

function LabelButton({ ep, className = '' }) {
  return (
    <button type="button" onClick={ep.onEditLabel} aria-label={ep.editLabel} title={ep.editLabel}
      className={`grid flex-shrink-0 place-items-center rounded-full text-foreground/40 transition-colors hover:text-primary ${className}`}>
      <Tag size={14} />
    </button>
  );
}

function ExtraButton({ ep, className = '' }) {
  if (!ep.extra) return null;
  const Icon = ep.extra.kind === 'official' ? ExternalLink : Bell;
  return (
    <button type="button" onClick={ep.extra.onClick} aria-label={ep.extra.label} title={ep.extra.label}
      className={`grid flex-shrink-0 place-items-center rounded-full text-foreground/55 transition-colors hover:text-primary ${className}`}>
      <Icon size={14} />
    </button>
  );
}

const playProps = (ep) => ({
  type: 'button',
  onClick: ep.onPlay,
  onPointerEnter: ep.onIntent,
  onTouchStart: ep.onIntent,
  onFocus: ep.onIntent,
});

function Name({ ep, className = '' }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className={`flex-shrink-0 font-black tabular-nums ${ep.current ? 'text-primary' : ep.seen ? 'text-muted-foreground' : 'text-foreground'} ${className}`}>{ep.name}</span>
      {ep.badges}
    </span>
  );
}

/** One line per episode. Phones get tall touch rows, wider screens a date column. */
export function EpisodeRow({ ep, layout }) {
  const phone = layout === 'phone';
  return (
    <li className={`group flex items-center gap-1 rounded-2xl pe-1.5 transition-colors ${ep.current ? 'bg-primary/10' : 'hover:bg-foreground/[0.05]'}`}>
      <button {...playProps(ep)} aria-current={ep.current || undefined}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <EpisodeStill n={ep.n} thumb={ep.thumb} fallback={ep.poster} seen={ep.seen} className={`flex-shrink-0 rounded-xl ${phone ? 'h-[70px] w-[118px]' : 'h-[60px] w-[106px]'}`} />
        <span className="min-w-0 flex-1">
          <Name ep={ep} className="text-[13.5px]" />
          {ep.title && <span className={`mt-0.5 block text-xs leading-snug text-muted-foreground ${phone ? 'line-clamp-2' : 'truncate'}`}><bdi>{ep.title}</bdi></span>}
          {phone && ep.metaShort && <span className="mt-1 block truncate text-[11px] text-muted-foreground/75">{ep.metaShort}</span>}
        </span>
        {layout === 'desktop' && (
          <span className="flex-shrink-0 text-end text-[11.5px] leading-relaxed text-muted-foreground">
            <span className="block">{ep.ago}</span>
            <span className="block text-muted-foreground/65">{ep.date}</span>
          </span>
        )}
      </button>
      <span className={`flex flex-shrink-0 items-center ${phone ? 'flex-col' : 'gap-0.5'}`}>
        {!phone && <ExtraButton ep={ep} className="h-9 w-9" />}
        <WatchedButton ep={ep} className="h-9 w-9" />
        {phone && ep.extra ? <ExtraButton ep={ep} className="h-9 w-9" /> : <LabelButton ep={ep} className="h-9 w-9" />}
      </span>
    </li>
  );
}

export function EpisodeCard({ ep }) {
  return (
    <li className="group relative min-w-0">
      <button {...playProps(ep)} aria-current={ep.current || undefined}
        className="block w-full rounded-2xl text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background">
        <span className={`relative block overflow-hidden rounded-2xl ${ep.current ? 'ring-2 ring-primary' : ''}`}>
          <EpisodeStill n={ep.n} thumb={ep.thumb} fallback={ep.poster} seen={ep.seen} className="aspect-video w-full" />
          <span className="absolute inset-0 grid place-items-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:hidden" aria-hidden="true">
            <Play size={30} fill="currentColor" className="text-white" />
          </span>
          {ep.duration && <span className="absolute bottom-2 end-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white" dir="ltr">{ep.duration}</span>}
        </span>
        <span className="block pe-[4.75rem] pt-2">
          <Name ep={ep} className="text-[13.5px]" />
        </span>
        <span className="mt-1 block min-h-[2.1rem] text-xs leading-snug text-muted-foreground">
          {ep.title && <span className="line-clamp-1"><bdi>{ep.title}</bdi></span>}
          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground/75" title={ep.date}>{ep.ago || ep.date}</span>
        </span>
      </button>
      {/* Same box as the still, so the buttons always start right below it. */}
      <span className="pointer-events-none absolute inset-x-0 top-0 aspect-video">
        <span className="pointer-events-auto absolute end-0 top-full mt-1 flex items-center">
          {ep.extra ? <ExtraButton ep={ep} className="h-9 w-9" /> : <LabelButton ep={ep} className="h-9 w-9" />}
          <WatchedButton ep={ep} className="h-8 w-8" />
        </span>
      </span>
    </li>
  );
}

/** Bottom sheet for the tools a phone has no room to keep on screen. */
export function EpisodeSheet({ open, title, closeLabel, dir, onClose, children }) {
  useBodyScrollLock(open);
  useBackClose(open, onClose);
  const closeRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[190] flex items-end" dir={dir} data-zord-overlay role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" tabIndex={-1} aria-label={closeLabel} onClick={onClose} className="absolute inset-0 bg-black/70" />
      <div className="relative max-h-[82dvh] w-full overflow-y-auto rounded-t-3xl border-t border-border bg-card p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-foreground duration-200 animate-in slide-in-from-bottom motion-reduce:animate-none">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-black">{title}</h3>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={closeLabel} className="grid h-11 w-11 place-items-center rounded-full bg-foreground/[0.06]"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    // The player shows this list too: stay visible above it, also in full screen.
    document.fullscreenElement || document.body,
  );
}
