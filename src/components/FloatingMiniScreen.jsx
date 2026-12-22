import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft, ChevronRight, ExternalLink, GripHorizontal, Loader2,
  Minimize2, PictureInPicture2, RefreshCw, TriangleAlert, X,
} from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { miniScreenOrigin, onMiniScreenOpen } from '@/lib/miniScreen';
import { loadHls } from '@/lib/loadHls';

const RECT_KEY = 'zord_mini_screen_rect';
const MIN_W = 260;
const MIN_H = 180;

function clampRect(rect) {
  if (typeof window === 'undefined') return rect;
  const maxW = Math.max(MIN_W, window.innerWidth - 16);
  const maxH = Math.max(MIN_H, window.innerHeight - 16);
  const w = Math.min(Math.max(rect.w, MIN_W), maxW);
  const h = Math.min(Math.max(rect.h, MIN_H), maxH);
  return {
    w,
    h,
    x: Math.min(Math.max(rect.x, 8), Math.max(8, window.innerWidth - w - 8)),
    y: Math.min(Math.max(rect.y, 8), Math.max(8, window.innerHeight - h - 8)),
  };
}

function defaultRect() {
  if (typeof window === 'undefined') return { x: 12, y: 12, w: 360, h: 260 };
  const w = Math.min(420, Math.max(MIN_W, window.innerWidth - 24));
  const h = Math.min(300, Math.max(MIN_H, Math.round(window.innerHeight * 0.42)));
  return {
    w,
    h,
    x: Math.max(8, window.innerWidth - w - 12),
    y: Math.max(8, window.innerHeight - h - 76),
  };
}

function readRect() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECT_KEY) || 'null');
    if (saved && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(Number(saved[k])))) {
      return clampRect({ x: Number(saved.x), y: Number(saved.y), w: Number(saved.w), h: Number(saved.h) });
    }
  } catch { /* ignore */ }
  return defaultRect();
}

/** Native video/HLS surface: no iframe, no site chrome, one decode pipeline. */
function MiniVideo({ panel, videoRef }) {
  const { t } = useLang();
  const [error, setError] = useState('');

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return undefined;
    let hls = null;
    let cancelled = false;
    let completed = false;
    let lastSaved = 0;
    let seeked = false;

    const onLoaded = () => {
      if (seeked) return;
      seeked = true;
      const start = Number(panel.initialTime) || 0;
      if (start > 0) {
        try { el.currentTime = Math.min(start, Math.max(0, (el.duration || start) - 1)); } catch { /* ignore */ }
      }
    };
    const onTime = () => {
      const duration = el.duration;
      if (!duration || !Number.isFinite(duration)) return;
      const now = Date.now();
      if (now - lastSaved >= 5000) {
        lastSaved = now;
        panel.onProgress?.(el.currentTime, duration);
      }
      if (!completed && (el.currentTime / duration >= 0.92 || (duration > 300 && el.currentTime >= duration - 90))) {
        completed = true;
        panel.onComplete?.();
      }
    };
    const onEnded = () => {
      if (completed) return;
      completed = true;
      panel.onComplete?.();
    };

    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);

    const isHls = panel.media.type === 'hls' || /\.m3u8(\?|$)/i.test(panel.media.url);
    if (isHls && el.canPlayType('application/vnd.apple.mpegurl')) {
      el.src = panel.media.url;
    } else if (isHls) {
      loadHls().then((Hls) => {
        if (cancelled) return;
        if (Hls.isSupported()) {
          hls = new Hls({ enableWorker: true });
          hls.loadSource(panel.media.url);
          hls.attachMedia(el);
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data?.fatal) setError(t('miniScreen.videoError'));
          });
        } else {
          setError(t('miniScreen.videoError'));
        }
      }).catch(() => { if (!cancelled) setError(t('miniScreen.videoError')); });
    } else {
      el.src = panel.media.url;
    }

    return () => {
      cancelled = true;
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
      hls?.destroy();
    };
  }, [panel, t, videoRef]);

  return (
    <div className="relative h-full w-full bg-black">
      <video
        ref={videoRef}
        poster={panel.poster || panel.imageUrl || undefined}
        controls
        autoPlay
        playsInline
        controlsList="nodownload"
        className="h-full w-full bg-black object-contain"
        onError={() => {
          // HLS.js handles its own fatal errors; a native <video> error here
          // is usually just the unsupported m3u8 source, not a dead stream.
          if (panel.media.type !== 'hls' && !/\.m3u8(\?|$)/i.test(panel.media.url)) setError(t('miniScreen.videoError'));
        }}
      />
      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/85 p-4 text-center text-white/80">
          <TriangleAlert size={22} className="text-amber-400" />
          <p className="text-[11px] font-bold">{error}</p>
          <a href={panel.media.url} target="_blank" rel="noopener noreferrer"
            className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[10px] font-black">
            <ExternalLink size={12} /> {t('miniScreen.openTab')}
          </a>
        </div>
      ) : null}
    </div>
  );
}

/** Native manga surface: one page at a time, preloads neighbours, keeps progress. */
function MiniReader({ panel }) {
  const { t } = useLang();
  const pages = panel.pages || [];
  const [page, setPage] = useState(() => Math.min(Math.max(Number(panel.initialPage) || 0, 0), Math.max(0, pages.length - 1)));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    panel.onPageChange?.(page, pages.length);
    const near = [pages[page - 1], pages[page + 1]].filter(Boolean);
    for (const src of near) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      img.decode?.().catch(() => {});
    }
  }, [page, pages, panel]);

  const go = (delta) => {
    setReady(false);
    setPage((current) => Math.min(Math.max(current + delta, 0), pages.length - 1));
  };
  if (!pages.length) return null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" dir="ltr">
      <img
        key={pages[page]}
        src={pages[page]}
        alt=""
        draggable={false}
        decoding="async"
        onLoad={() => setReady(true)}
        onError={() => setReady(true)}
        className="h-full w-full select-none object-contain"
      />
      {!ready ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60">
          <Loader2 size={20} className="animate-spin text-white/70" />
        </div>
      ) : null}

      <button type="button" onClick={() => go(-1)} disabled={page <= 0} aria-label={t('miniScreen.prevPage')}
        className="absolute inset-y-0 left-0 flex w-1/4 items-center justify-start pl-2 text-white/25 transition-colors hover:text-white/80 disabled:opacity-0">
        <span className="rounded-full bg-black/40 p-1.5 backdrop-blur"><ChevronLeft size={18} /></span>
      </button>
      <button type="button" onClick={() => go(1)} disabled={page >= pages.length - 1} aria-label={t('miniScreen.nextPage')}
        className="absolute inset-y-0 right-0 flex w-1/4 items-center justify-end pr-2 text-white/25 transition-colors hover:text-white/80 disabled:opacity-0">
        <span className="rounded-full bg-black/40 p-1.5 backdrop-blur"><ChevronRight size={18} /></span>
      </button>

      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-black/65 px-3 py-1 text-[10px] font-black text-white/85 backdrop-blur"
        dir="ltr">
        {page + 1} / {pages.length}
        {panel.chapterLabel ? <span className="text-white/45"> · {panel.chapterLabel}</span> : null}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/10">
        <div className="h-full bg-neon transition-[width] duration-200" style={{ width: `${((page + 1) / pages.length) * 100}%` }} />
      </div>
    </div>
  );
}

/**
 * Global mini-surface with three native modes:
 * - iframe: external site (only when the site allows framing)
 * - video: extracted video/HLS rendered by My Zord itself
 * - reader: extracted manga pages rendered by My Zord itself
 *
 * The video/reader modes avoid iframe overhead entirely and keep the same
 * progress callbacks as the full player/reader.
 */
export default function FloatingMiniScreen() {
  const { t, dir } = useLang();
  const [panel, setPanel] = useState(null);
  const [rect, setRect] = useState(readRect);
  const [minimized, setMinimized] = useState(false);
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const frameRef = useRef(null);
  const videoRef = useRef(null);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);

  const mode = panel?.mode || 'iframe';
  const isIframe = mode === 'iframe';
  const isVideo = mode === 'video';
  const isReader = mode === 'reader';

  useEffect(() => onMiniScreenOpen((detail) => {
    setPanel(detail);
    setMinimized(false);
    setLoaded(false);
    setBlocked(false);
    setReload((n) => n + 1);
  }), []);

  useEffect(() => {
    if (dragging || resizing) return;
    try { localStorage.setItem(RECT_KEY, JSON.stringify(rect)); } catch { /* storage full */ }
  }, [rect, dragging, resizing]);

  useEffect(() => {
    if (!panel || !isIframe || loaded) return undefined;
    const timer = setTimeout(() => setBlocked(true), 7000);
    return () => clearTimeout(timer);
  }, [panel, isIframe, loaded, reload]);

  useEffect(() => {
    if (!dragging) return undefined;
    const move = (event) => {
      const start = dragRef.current;
      if (!start) return;
      setRect((current) => clampRect({
        ...current,
        x: event.clientX - start.dx,
        y: event.clientY - start.dy,
      }));
    };
    const stop = () => setDragging(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [dragging]);

  useEffect(() => {
    if (!resizing) return undefined;
    const move = (event) => {
      const start = resizeRef.current;
      if (!start) return;
      const nextW = Math.max(MIN_W, start.w + (start.x - event.clientX));
      const nextH = Math.max(MIN_H, start.h + (event.clientY - start.y));
      setRect((current) => clampRect({
        ...current,
        x: start.x + (start.w - nextW),
        y: start.y,
        w: nextW,
        h: nextH,
      }));
    };
    const stop = () => setResizing(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [resizing]);

  useEffect(() => {
    if (!panel || !isIframe) return undefined;
    const expectedOrigin = miniScreenOrigin(panel.url);
    const onMessage = (event) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      if (expectedOrigin && event.origin !== expectedOrigin) return;
      if (event.data?.type === 'zord:mini-screen:close') setPanel(null);
      if (event.data?.type === 'zord:mini-screen:reload') setReload((n) => n + 1);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [panel, isIframe]);

  const startDrag = useCallback((event) => {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    dragRef.current = { dx: event.clientX - rect.x, dy: event.clientY - rect.y };
    setDragging(true);
  }, [rect.x, rect.y]);

  const startResize = useCallback((event) => {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    resizeRef.current = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
    setResizing(true);
  }, [rect]);

  const retry = () => {
    setLoaded(false);
    setBlocked(false);
    setReload((n) => n + 1);
  };

  const openOsPip = () => {
    const video = videoRef.current;
    if (video?.requestPictureInPicture) video.requestPictureInPicture().catch(() => {});
  };

  if (!panel || typeof document === 'undefined') return null;

  const height = minimized ? 44 : rect.h;

  return createPortal(
    <div
      data-mini-screen
      data-mini-screen-mode={mode}
      dir={dir}
      className="fixed left-0 top-0 z-[230] flex flex-col overflow-hidden rounded-2xl border border-white/10 border-t-2 border-t-neon/70 bg-card/95 shadow-[0_24px_80px_-12px_rgba(0,0,0,.85)] ring-1 ring-black/40 backdrop-blur-xl"
      style={{
        width: rect.w,
        height,
        transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
        willChange: dragging || resizing ? 'transform, width, height' : undefined,
      }}
    >
      <div
        onPointerDown={startDrag}
        className="flex h-11 flex-shrink-0 touch-none cursor-move select-none items-center gap-2 border-b border-white/10 bg-[#0d0d0f]/80 px-2.5 backdrop-blur-xl"
      >
        <GripHorizontal size={15} className="flex-shrink-0 text-white/35" />
        <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg bg-neon/15 text-neon">
          <PictureInPicture2 size={13} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-black text-white">{panel.title || t('miniScreen.title')}</p>
          {panel.subtitle ? <p className="truncate text-[9px] text-white/40">{panel.subtitle}</p> : null}
        </div>

        {isVideo ? (
          <button type="button" onClick={openOsPip} aria-label={t('miniScreen.osPip')} title={t('miniScreen.osPip')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white">
            <PictureInPicture2 size={13} />
          </button>
        ) : null}
        {!isReader ? (
          <button type="button" onClick={retry} aria-label={t('miniScreen.reload')} title={t('miniScreen.reload')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white">
            <RefreshCw size={13} />
          </button>
        ) : null}
        {panel.url ? (
          <a href={panel.url} target="_blank" rel="noopener noreferrer" aria-label={t('miniScreen.openTab')} title={t('miniScreen.openTab')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white">
            <ExternalLink size={13} />
          </a>
        ) : null}
        <button type="button" onClick={() => setMinimized((v) => !v)} aria-label={minimized ? t('miniScreen.restore') : t('miniScreen.minimize')}
          title={minimized ? t('miniScreen.restore') : t('miniScreen.minimize')}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white">
          <Minimize2 size={13} />
        </button>
        <button type="button" onClick={() => setPanel(null)} aria-label={t('miniScreen.close')} title={t('miniScreen.close')}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-white/45 hover:bg-red-500/20 hover:text-red-300">
          <X size={14} />
        </button>
      </div>

      {!minimized && (
        <div className="relative min-h-0 flex-1 bg-black">
          {isIframe ? (
            <>
              {!loaded && !blocked && (
                <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black text-white/55">
                  <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />
                  <p className="text-[10px]">{t('miniScreen.loading')}</p>
                </div>
              )}
              <iframe
                key={`${panel.url}:${reload}`}
                ref={frameRef}
                src={panel.url}
                title={panel.title || t('miniScreen.title')}
                loading="lazy"
                sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
                allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
                referrerPolicy="no-referrer-when-downgrade"
                onLoad={() => {
                  setLoaded(true);
                  setBlocked(false);
                  try {
                    frameRef.current?.contentWindow?.postMessage(
                      { type: 'zord:mini-screen:ready', version: 1 },
                      miniScreenOrigin(panel.url) || '*',
                    );
                  } catch { /* cross-origin */ }
                }}
                onError={() => setBlocked(true)}
                className={`h-full w-full border-0 bg-white ${blocked ? 'pointer-events-none opacity-0' : ''}`}
              />
              {blocked && (
                <div className="absolute inset-0 flex items-center justify-center p-4">
                  <div className="max-w-xs rounded-2xl border border-border/50 bg-card p-4 text-center">
                    <PictureInPicture2 size={22} className="mx-auto mb-2 text-amber-400" />
                    <p className="text-xs font-black text-foreground">{t('miniScreen.blockedTitle')}</p>
                    <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{t('miniScreen.blockedHint')}</p>
                    <a href={panel.url} target="_blank" rel="noopener noreferrer"
                      className="mt-3 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-neon px-3 text-[11px] font-black text-primary-foreground">
                      <ExternalLink size={13} /> {t('miniScreen.openTab')}
                    </a>
                  </div>
                </div>
              )}
            </>
          ) : isVideo ? (
            <MiniVideo key={`${panel.media.url}:${reload}`} panel={panel} videoRef={videoRef} />
          ) : (
            <MiniReader key={`${panel.pages?.[0] || ''}:${panel.pages?.length || 0}:${reload}`} panel={panel} />
          )}

          <div
            onPointerDown={startResize}
            aria-label={t('miniScreen.resize')}
            className="absolute bottom-0 left-0 z-20 h-5 w-5 cursor-nesw-resize touch-none"
            style={{ background: 'linear-gradient(45deg, transparent 45%, rgba(255,255,255,.45) 46%, rgba(255,255,255,.45) 54%, transparent 55%)' }}
          />
        </div>
      )}
    </div>,
    document.body,
  );
}
