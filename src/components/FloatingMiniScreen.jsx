import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft, ChevronRight, ExternalLink, Loader2, PictureInPicture2, TriangleAlert, X,
} from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { exitMiniScreenFullscreen, miniScreenOrigin, onMiniScreenOpen } from '@/lib/miniScreen';
import { loadHls } from '@/lib/loadHls';
import useMediaSession from '@/hooks/useMediaSession';
import ErrorDetails from '@/components/diagnostics/ErrorDetails';
import { reportError } from '@/lib/errorMonitor';
import FramedIframe from '@/components/player/FramedIframe';
import { useBackClose } from '@/hooks/useBackClose';

/** Native video/HLS surface: no iframe, no site chrome, one decode pipeline. */
function MiniVideo({ panel, videoRef }) {
  const { t } = useLang();
  const [error, setError] = useState('');
  useMediaSession(videoRef, { work: panel.title || '', episode: panel.subtitle || '', covers: [panel.poster, panel.imageUrl] });
  useEffect(() => {
    if (!error) return;
    reportError({ details: error, source: 'FloatingMiniScreen', notify: false, severity: 'warning', context: { mediaType: panel.media.type } }).catch(() => {});
  }, [error, panel.media.type]);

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
          <ErrorDetails details={error} context={{ source: 'FloatingMiniScreen', mediaType: panel.media.type }} compact />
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
 * Full-screen native surface for an opened episode/chapter.
 *
 * It intentionally has no title bar, drag handle, resize corner, minimize or
 * reload controls: once a source opens, it fills the app viewport at the
 * player's position and stays there until the viewer closes it. The video and
 * reader modes render My Zord's own player/reader; only iframe mode falls back
 * to the source page when the site explicitly allows framing.
 */
export default function FloatingMiniScreen() {
  const { t, dir } = useLang();
  const [panel, setPanel] = useState(null);
  useBackClose(panel, () => setPanel(null));
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const frameRef = useRef(null);
  const videoRef = useRef(null);

  const mode = panel?.mode || 'iframe';
  const isIframe = mode === 'iframe';
  const isVideo = mode === 'video';

  useEffect(() => onMiniScreenOpen((detail) => {
    setPanel(detail);
    setLoaded(false);
    setBlocked(false);
    setReload((n) => n + 1);
  }), []);

  useEffect(() => {
    if (!panel) exitMiniScreenFullscreen();
  }, [panel]);

  useEffect(() => () => exitMiniScreenFullscreen(), []);

  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel]);

  useEffect(() => {
    if (!panel) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [panel]);

  useEffect(() => {
    if (!panel || !isIframe || loaded) return undefined;
    const timer = setTimeout(() => setBlocked(true), 7000);
    return () => clearTimeout(timer);
  }, [panel, isIframe, loaded, reload]);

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

  if (!panel || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-mini-screen
      data-mini-screen-mode={mode}
      dir={dir}
      className="fixed inset-0 z-[230] flex h-[100dvh] w-screen flex-col overflow-hidden bg-black"
    >
      <div className="relative min-h-0 flex-1 bg-black">
        {isIframe ? (
          <>
            {!loaded && !blocked && (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black text-white/55">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />
                <p className="text-[10px]">{t('miniScreen.loading')}</p>
              </div>
            )}
            <FramedIframe
              key={`${panel.url}:${reload}`}
              src={panel.url}
              title={panel.title || t('miniScreen.title')}
              iframeRef={frameRef}
              controls={loaded && !blocked}
              initialOffset={0}
              defaultCrop={12}
              defaultZoom={1.14}
              className={`h-full w-full ${blocked ? 'pointer-events-none opacity-0' : ''}`}
              iframeClassName="h-full w-full"
              sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
              allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="no-referrer-when-downgrade"
              onError={() => setBlocked(true)}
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

        <button type="button" onClick={() => setPanel(null)} aria-label={t('miniScreen.close')} title={t('miniScreen.close')}
          className="absolute right-3 z-40 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/80 backdrop-blur transition-colors hover:bg-red-500/25 hover:text-white"
          style={{ top: 'calc(var(--safe-top, 0px) + 0.75rem)' }}>
          <X size={16} />
        </button>
      </div>
    </div>,
    document.body,
  );
}
