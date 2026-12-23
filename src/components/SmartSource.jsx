/**
 * SmartSource — a source opens as a native player/reader, not as a website.
 *
 * search page → matching work → episode/chapter → only the video or pages.
 * The page is read through smartSource's reader relay; the app never injects
 * the remote HTML, only renders the extracted media URLs in its own UI.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { loadHls } from '../lib/loadHls';
import { useLang } from '../lib/i18n';
import {
  Captions, CheckCircle2, ChevronLeft, ChevronRight, Film, Languages, Link2,
  List, Loader2, Maximize, Maximize2, Minimize, Pause, PictureInPicture2, Play,
  RotateCcw, RotateCw, Search, Settings, SkipBack, SkipForward, SlidersHorizontal, Sparkles,
  TriangleAlert, Volume2, VolumeX, X, BookOpen, ExternalLink,
} from 'lucide-react';
import { findChapters, findAllChaptersUrl, findNextPage, findSearchFormUrl, findSiteEntry, findWorkLinks, extractMedia, mediaError, smartPage, canFocusUrl, relayProxyUrl } from '../lib/smartSource';
import { isBlocked } from '../lib/contentFilter';
import { resolveAutoSource } from '../lib/autoSource';
import { resolveAnime4upStream, resolveAnime4upServer, extractVnxStream } from '../lib/anime4up';
import { saveContinue, ensureContinue, getContinueFor } from '../lib/continueStore';
import { captureEpisodeFrame } from '../lib/episodeThumbs';
import MangaReader from './MangaReader';
import AutoRetry from './AutoRetry';
import { openMiniPlayer, openMiniScreen } from '../lib/miniScreen';
import { logPlaybackFailure } from '../lib/playbackLog';

const ACCENT = '#DC143C';

function StageShell({ children, title, subtitle, onClose, onBack, extra, onMini, locked = false, overlay = false, chromeHidden = false }) {
  const { t, dir } = useLang();
  const rootRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  useEffect(() => {
    const root = rootRef.current;
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
    const focusables = () => Array.from(root?.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') || [])
      .filter((el) => el.offsetParent !== null);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (lockedRef.current) { e.preventDefault(); return; }
        e.preventDefault();
        closeRef.current?.();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const timer = setTimeout(() => focusables()[0]?.focus(), 40);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overscrollBehavior = prevOverscroll;
      const fs = document.fullscreenElement;
      if (fs && root?.contains(fs)) {
        try { document.exitFullscreen?.(); } catch { /* ignore */ }
      }
    };
  }, []);

    const shell = (
    <div ref={rootRef} role="dialog" aria-modal="true" tabIndex={-1} data-zord-overlay data-zord-player-locked={locked ? 'true' : undefined}
      className={`fixed inset-0 z-[175] flex flex-col bg-black outline-none ${overlay ? 'overflow-hidden' : ''}`} dir={dir}>
      <div
        className={overlay
          ? `absolute inset-x-0 top-0 z-50 flex items-center gap-2 px-3 py-2.5 bg-gradient-to-b from-black/95 via-black/70 to-transparent transition-opacity duration-300 ${chromeHidden ? 'pointer-events-none opacity-0' : 'opacity-100'}`
          : 'flex items-center gap-2 px-3 py-2.5 bg-[#0d0d0f]/95 border-b border-white/[0.07] flex-shrink-0'}
        style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}>
        {overlay && locked ? (
          <button onClick={onClose} aria-label={t('smartSource.close')} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-95 hover:bg-white/15">
            <X size={18} />
          </button>
        ) : !locked && (onBack ? (
          <button onClick={onBack} aria-label={t('smartSource.back')} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-95 hover:bg-white/15">
            {dir === 'rtl' ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          </button>
        ) : (
          <button onClick={onClose} aria-label={t('smartSource.close')} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-95 hover:bg-white/15">
            <X size={18} />
          </button>
        ))}
        <div className="min-w-0 flex-1">
          <p className={`truncate font-black text-white ${overlay ? 'text-[15px] sm:text-lg' : 'text-sm'}`}>{title}</p>
          <p className={`truncate font-bold text-white/45 ${overlay ? 'text-[10.5px] sm:text-xs' : 'text-[10px]'}`}>{subtitle}</p>
        </div>
        {onMini ? (
          <button type="button" onClick={onMini} aria-label={t('miniScreen.open')} title={t('miniScreen.open')}
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-95 hover:bg-white/15">
            <Maximize2 size={16} />
          </button>
        ) : null}
        {extra}
        {!locked && onBack && onClose && (
          <button onClick={onClose} aria-label={t('smartSource.close')} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-95 hover:bg-white/15">
            <X size={18} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(shell, document.body) : shell;
}

function formatClock(value) {
  const total = Math.max(0, Math.floor(Number(value) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function PlayerButton({ label, onClick, children, active = false, className = '' }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      onClick={onClick}
      whileTap={{ scale: 0.86 }}
      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
      className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full sm:h-9 sm:w-9 border border-white/[0.08] bg-white/[0.055] text-white shadow-[0_8px_24px_-14px_rgba(220,20,60,.8)] transition-colors hover:bg-white/[0.12] ${active ? 'text-[#ff4057]' : ''} ${className}`}
    >
      {children}
    </motion.button>
  );
}

function SeekBadge({ forward, seconds }) {
  return (
    <span className="relative flex h-6 w-6 items-center justify-center">
      {forward ? <RotateCw size={21} /> : <RotateCcw size={21} />}
      <span className="absolute text-[7px] font-black tabular-nums">{seconds}</span>
    </span>
  );
}

function SmartVideo({ media, onClose, onBack, title, onProgress, onComplete, initialTime = 0, langButton = null, onOpenSource = null, onRetry = null, servers = [], onPickServer = null, serverBusyKey = '', serverError = '', onServerFailed = null, workKey = '', episodeNumber = null, onPrevEpisode = null, onNextEpisode = null, hasPrev = false, hasNext = false }) {
  const { t, dir, lang } = useLang();
  const ref = useRef(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [trackList, setTrackList] = useState([]);
  const [levels, setLevels] = useState([]);
  const [quality, setQuality] = useState(-1);
  const [now, setNow] = useState(initialTime || 0);
  const [total, setTotal] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [hud, setHud] = useState(true);
  const [hudTick, setHudTick] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [seekFx, setSeekFx] = useState(null);
  const [endCard, setEndCard] = useState(null); // { next: boolean }
  const [endCountdown, setEndCountdown] = useState(10);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [panel, setPanel] = useState(null); // 'settings' | 'quality' | 'servers'
  const [captionIdx, setCaptionIdx] = useState(-1);
  const captionIdxRef = useRef(-1);
  const autoNext = (() => { try { return localStorage.getItem('zord_autoplay') !== 'false'; } catch { return true; } })();
  const playerRef = useRef(null);
  const seekFxTimer = useRef(null);
  const gestureRef = useRef(null);
  const lastTapRef = useRef({ t: 0, side: null });
  const lastMouseRef = useRef(0);
  const clickTimerRef = useRef(null);
  const lastBumpRef = useRef(0);
  const hlsRef = useRef(null);
  const isHls = media.type === 'hls' || /\.m3u8(\?|$)/i.test(media.url);
  // Parent render callbacks are not part of the stream lifecycle. Keeping them
  // in refs prevents a parent re-render from tearing down and reloading HLS.
  const onCompleteRef = useRef(onComplete);
  const onProgressRef = useRef(onProgress);
  const onServerFailedRef = useRef(onServerFailed);
  const onRetryRef = useRef(onRetry);
  const failedOnceRef = useRef(false);
  const autoRecoverRef = useRef(0);
  onCompleteRef.current = onComplete;
  onProgressRef.current = onProgress;
  onServerFailedRef.current = onServerFailed;
  onRetryRef.current = onRetry;

  useEffect(() => { autoRecoverRef.current = 0; }, [workKey, episodeNumber]);

  // End card: a real finish (not the 92% watched threshold) gets a
  // 10-second next-episode prompt. Auto advances only when the viewer has the
  // existing Auto setting on; otherwise Play now / Cancel are explicit.
  useEffect(() => {
    if (!endCard?.next || !autoNext || !onNextEpisode) return undefined;
    if (endCountdown <= 0) { onNextEpisode(); setEndCard(null); return undefined; }
    const timer = setTimeout(() => setEndCountdown((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [endCard, endCountdown, autoNext, onNextEpisode]);

  // Keyboard control inside the full-screen player. Shift+N / Shift+P match
  // the page player's next/previous shortcuts; arrows seek 10 seconds.
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || document.activeElement?.isContentEditable) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-10); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(10); }
      else if (e.key === ' ' && !e.shiftKey) { e.preventDefault(); togglePlay(); }
      else if (e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFullscreen(); }
      else if (e.key.toLowerCase() === 'm') { e.preventDefault(); toggleMute(); }
      else if (e.shiftKey && e.key.toLowerCase() === 'n' && hasNext) { e.preventDefault(); onNextEpisode?.(); }
      else if (e.shiftKey && e.key.toLowerCase() === 'p' && hasPrev) { e.preventDefault(); onPrevEpisode?.(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasNext, hasPrev, onNextEpisode, onPrevEpisode]);

  useEffect(() => {
    const el = ref.current;
    if (!el || media.kind !== 'video') return undefined;
    let completed = false;
    let lastSaved = 0;
    let seeked = false;
    let ready = false;
    let captured = false;
    let hls;
    let cancelled = false;
    failedOnceRef.current = false;
    setError('');
    setLoading(true);
    setPaused(false);
    setLevels([]);
    setQuality(-1);
    setNow(initialTime || 0);
    setTotal(0);
    setBuffered(0);
    setHud(true);
    setSeekFx(null);
    hlsRef.current = null;
    const markReady = () => {
      if (cancelled || ready) return;
      ready = true;
      setLoading(false);
    };
    // One automatic recovery per episode: swap server, or resolve the source
    // page again for a fresh signed CDN token, and resume at the same second.
    const recover = () => {
      if (cancelled || autoRecoverRef.current >= 2) return;
      autoRecoverRef.current += 1;
      Promise.resolve(onServerFailedRef.current?.())
        .then((switched) => {
          if (!switched && !cancelled) onRetryRef.current?.(el.currentTime);
        })
        .catch(() => { if (!cancelled) onRetryRef.current?.(el.currentTime); });
    };
    const fail = (message) => {
      if (cancelled) return;
      setLoading(false);
      setError(message);
      logPlaybackFailure({
        malId: workKey,
        episode: episodeNumber,
        source: media.currentServerKey || media.pageUrl || media.url,
        error: message,
      });
      if (!failedOnceRef.current) {
        failedOnceRef.current = true;
        recover();
      }
    };
    const tryPlay = () => {
      if (cancelled) return;
      el.play().then(() => { setPaused(false); setAutoplayMuted(false); }).catch(() => {
        // Browsers often block audible autoplay. Try muted autoplay and show
        // an explicit Unmute prompt instead of silently parking at 0:00.
        el.muted = true;
        el.play().then(() => { setPaused(false); setMuted(true); setAutoplayMuted(true); }).catch(() => setPaused(true));
      });
    };
    const finish = () => {
      if (completed) return;
      completed = true;
      onCompleteRef.current?.();
    };
    // After a mid-playback language switch, resume at the position the
    // viewer was at instead of restarting the episode from zero.
    const onLoadedMeta = () => {
      markReady();
      if (seeked || !initialTime) return;
      seeked = true;
      try { el.currentTime = Math.min(initialTime, Math.max(0, (el.duration || initialTime) - 1)); } catch { /* ignore */ }
    };
    let lastProgress = 0;
    let lastProgressAt = Date.now();
    const onTime = () => {
      const d = el.duration;
      if (!d || !Number.isFinite(d)) return;
      // One real frame per episode becomes its cover; later visits reuse it.
      if (!captured && el.currentTime >= Math.min(5, d * 0.12)) {
        captured = true;
        captureEpisodeFrame(el, workKey, episodeNumber);
      }
      if (Math.abs(el.currentTime - lastProgress) > 0.25) {
        lastProgress = el.currentTime;
        lastProgressAt = Date.now();
      }
      const now = Date.now();
      if (!completed && now - lastSaved >= 5000) { lastSaved = now; onProgressRef.current?.(el.currentTime, d); }
      // The last ~90 seconds of a normal episode are its ending/credits.
      if (el.currentTime / d >= 0.90 || (d > 300 && el.currentTime >= d - 90)) finish();
    };
    // A stalled segment (expired token / dead CDN) stops timeupdate forever.
    // Detect it and refresh the source instead of leaving a frozen frame.
    const stallWatch = setInterval(() => {
      if (cancelled || !ready || el.paused || el.ended || el.currentTime === 0) {
        lastProgressAt = Date.now();
        return;
      }
      if (Date.now() - lastProgressAt > 20000) {
        lastProgressAt = Date.now();
        recover();
      }
    }, 5000);
    const onEnded = () => {
      finish();
      if (!cancelled) { setEndCard({ next: Boolean(hasNext) }); setEndCountdown(10); }
    };
    const onVideoError = () => fail(t('smartSource.cannotPlayLinkInApp'));
    const onPlay = () => { setPaused(false); markReady(); };
    const onPause = () => setPaused(true);
    const onCanPlay = () => markReady();
    el.addEventListener('loadedmetadata', onLoadedMeta);
    el.addEventListener('canplay', onCanPlay);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onVideoError);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);

    if (isHls) {
      // Prefer hls.js even when the browser advertises native HLS: Chromium
      // variants can return "maybe" for canPlayType and still fail to decode.
      loadHls().then((Hls) => {
        if (cancelled) return;
        if (Hls.isSupported()) {
          hls = new Hls({ enableWorker: true, lowLatencyMode: false });
          hlsRef.current = hls;
          hls.loadSource(media.url);
          hls.attachMedia(el);
          hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
            const parsed = (data?.levels || [])
              .map((level, index) => ({
                id: index,
                height: Number(level?.height) || 0,
                label: level?.height ? `${level.height}p` : `L${index + 1}`,
              }))
              .sort((a, b) => b.height - a.height);
            setLevels(parsed);
            setQuality(-1);
            markReady();
            tryPlay();
          });
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (data?.fatal) fail(t('smartSource.cannotPlayLinkInApp'));
          });
        } else if (el.canPlayType('application/vnd.apple.mpegurl')) {
          el.src = media.url;
          tryPlay();
        } else {
          fail(t('smartSource.browserUnsupportedStream'));
        }
      }).catch(() => fail(t('smartSource.cannotPlayLinkInApp')));
    } else {
      el.src = media.url;
      tryPlay();
    }

    // A dead CDN can leave <video> black forever with no error event. Surface
    // it instead of leaving the viewer on a silent player.
    const watchdog = setTimeout(() => {
      if (!ready && !cancelled) fail(t('smartSource.streamTimedOut'));
    }, 15000);

    return () => {
      cancelled = true;
      clearTimeout(watchdog);
      clearInterval(stallWatch);
      el.removeEventListener('loadedmetadata', onLoadedMeta);
      el.removeEventListener('canplay', onCanPlay);
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onVideoError);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      hls?.destroy();
      if (hlsRef.current === hls) hlsRef.current = null;
    };
  }, [media, initialTime, isHls, reloadKey, t, workKey, episodeNumber, hasNext]);

  // Anime4up embeds WebVTT tracks in the stream page. Fetch through the
  // CORS relay and turn them into blob tracks so the native player can show
  // Arabic/English captions without touching the source HTML.
  useEffect(() => {
    const raw = Array.isArray(media?.subtitleTracks) ? media.subtitleTracks : [];
    if (!raw.length) { setTrackList([]); return undefined; }
    let cancelled = false;
    const blobs = [];
    (async () => {
      const out = [];
      for (const track of raw) {
        if (!track?.file) continue;
        let text = null;
        for (const url of [relayProxyUrl(track.file), track.file]) {
          try {
            const r = await fetch(url);
            if (r.ok) { text = await r.text(); break; }
          } catch { /* try the next route */ }
        }
        if (!text || !/^WEBVTT/i.test(text.trim())) continue;
        const blob = new Blob([text], { type: 'text/vtt' });
        blobs.push(blob);
        out.push({ ...track, url: URL.createObjectURL(blob) });
      }
      if (!cancelled) setTrackList(out);
    })();
    return () => {
      cancelled = true;
      blobs.forEach((blob) => URL.revokeObjectURL(blob));
    };
  }, [media]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !trackList.length) return undefined;
    const show = () => {
      const idx = captionIdxRef.current;
      Array.from(el.textTracks || []).forEach((track, i) => { track.mode = i === idx ? 'showing' : 'disabled'; });
    };
    if (captionIdxRef.current < 0 && trackList.length) {
      captionIdxRef.current = 0;
      setCaptionIdx(0);
    }
    show();
    el.addEventListener('loadedmetadata', show);
    return () => el.removeEventListener('loadedmetadata', show);
  }, [trackList]);

  const changeQuality = (id) => {
    if (hlsRef.current) hlsRef.current.currentLevel = id;
    setQuality(id);
  };
  const qualityOptions = [{ id: -1, label: t('smartSource.qualityAuto') }, ...levels];

  const bumpHud = useCallback((force = false) => {
    const ts = Date.now();
    if (!force && ts - lastBumpRef.current < 110) return;
    lastBumpRef.current = ts;
    setHud(true);
    setHudTick((n) => n + 1);
  }, []);

  const applyCaption = useCallback((idx) => {
    const el = ref.current;
    const tracks = el?.textTracks;
    if (!tracks?.length) return;
    Array.from(tracks).forEach((track, i) => { track.mode = i === idx ? 'showing' : 'disabled'; });
    captionIdxRef.current = idx;
    setCaptionIdx(idx);
    bumpHud(true);
  }, [bumpHud]);

  const cycleCaption = useCallback(() => {
    if (!trackList.length) return;
    const next = captionIdx + 1 >= trackList.length ? -1 : captionIdx + 1;
    applyCaption(next);
  }, [applyCaption, captionIdx, trackList.length]);

  useEffect(() => {
    if (!hud || paused || loading || error || panel) return undefined;
    const timer = setTimeout(() => setHud(false), 3200);
    return () => clearTimeout(timer);
  }, [hud, paused, loading, error, hudTick, panel]);

  useEffect(() => {
    const onFsChange = () => {
      setFullscreen(Boolean(document.fullscreenElement && playerRef.current?.contains(document.fullscreenElement)));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => () => {
    clearTimeout(seekFxTimer.current);
    clearTimeout(clickTimerRef.current);
  }, []);

  const togglePlay = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
    bumpHud(true);
  }, [bumpHud]);

  const seekTo = useCallback((value) => {
    const el = ref.current;
    if (!el || !Number.isFinite(el.duration)) return;
    el.currentTime = Math.max(0, Math.min(el.duration - 0.1, value));
    setNow(el.currentTime);
    bumpHud(true);
  }, [bumpHud]);

  const seekBy = useCallback((delta) => {
    const el = ref.current;
    if (el) seekTo(el.currentTime + delta);
  }, [seekTo]);

  const toggleMute = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
    bumpHud(true);
  }, [bumpHud]);

  const applyVolume = useCallback((value) => {
    const el = ref.current;
    if (!el) return;
    const v = Math.max(0, Math.min(1, value));
    el.volume = v;
    el.muted = v === 0;
    setVolume(v);
    setMuted(v === 0);
    bumpHud(true);
  }, [bumpHud]);

  const cycleSpeed = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next = speed === 1 ? 1.25 : speed === 1.25 ? 1.5 : speed === 1.5 ? 2 : 1;
    el.playbackRate = next;
    setSpeed(next);
    bumpHud(true);
  }, [speed, bumpHud]);

  const toggleFullscreen = useCallback(async () => {
    const box = playerRef.current;
    const el = ref.current;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else if (box?.requestFullscreen) {
        await box.requestFullscreen();
      } else {
        el?.webkitEnterFullscreen?.();
      }
    } catch { /* browser denied fullscreen */ }
    bumpHud(true);
  }, [bumpHud]);

  const togglePip = useCallback(async () => {
    const el = ref.current;
    if (!el || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await el.requestPictureInPicture?.();
      setPip(Boolean(document.pictureInPictureElement));
    } catch { /* unsupported or blocked */ }
    bumpHud(true);
  }, [bumpHud]);

  const onSurfaceDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    gestureRef.current = {
      x: e.clientX, y: e.clientY,
      side: e.clientX - rect.left < rect.width / 2 ? 'left' : 'right',
      mouse: e.pointerType === 'mouse',
      moved: false,
    };
  };

  const onSurfaceMove = (e) => {
    const g = gestureRef.current;
    if (!g) return;
    if (Math.abs(e.clientX - g.x) > 8 || Math.abs(e.clientY - g.y) > 8) g.moved = true;
  };

  const onSurfaceUp = (e) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g || g.moved) return;
    if (Math.abs(e.clientX - g.x) > 20 || Math.abs(e.clientY - g.y) > 20) return;

    if (g.mouse) {
      const ts = Date.now();
      if (ts - lastMouseRef.current < 280) {
        lastMouseRef.current = 0;
        clearTimeout(clickTimerRef.current);
        toggleFullscreen();
        return;
      }
      lastMouseRef.current = ts;
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = setTimeout(() => {
        if (lastMouseRef.current !== ts) return;
        lastMouseRef.current = 0;
        togglePlay();
      }, 230);
      return;
    }

    const ts = Date.now();
    if (ts - lastTapRef.current.t < 300 && lastTapRef.current.side === g.side) {
      const side = g.side;
      seekBy(side === 'left' ? -10 : 10);
      setSeekFx((prev) => {
        const same = prev && prev.side === side && ts - prev.at < 900;
        return { side, total: same ? prev.total + (side === 'left' ? -10 : 10) : (side === 'left' ? -10 : 10), at: ts };
      });
      clearTimeout(seekFxTimer.current);
      seekFxTimer.current = setTimeout(() => setSeekFx(null), 900);
      lastTapRef.current = { t: 0, side: null };
      return;
    }
    lastTapRef.current = { t: ts, side: g.side };
    if (hud && !paused) setHud(false);
    else bumpHud(true);
  };

  const cancelSurface = () => { gestureRef.current = null; };

  const progress = total > 0 ? Math.max(0, Math.min(100, (now / total) * 100)) : 0;
  const canPip = typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);

  const chromeHidden = !loading && !error && !paused && !hud && !panel;
  const qualityLabel = quality === -1
    ? t('smartSource.qualityAuto')
    : (levels.find((level) => level.id === quality)?.label || t('videoPlayer.quality'));

  return (
    <StageShell title={title} subtitle={t('smartSource.playerInAppSubtitle')} onClose={onClose} onBack={onBack} extra={langButton} locked
      overlay chromeHidden={chromeHidden}
      onMini={() => {
        const el = ref.current;
        if (openMiniPlayer({
          media,
          title,
          subtitle: t('smartSource.playerInAppSubtitle'),
          initialTime: el?.currentTime || initialTime,
          poster: media?.poster || media?.imageUrl,
          onProgress,
          onComplete,
        })) {
          el?.pause();
          onClose?.();
        }
      }}>
      <div className="relative flex-1 flex items-center justify-center bg-black">
        {serverError && (
          <p className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 rounded-full bg-black/80 border border-amber-400/30 px-3 py-1.5 text-[10px] font-bold text-amber-200"
            dir="rtl">
            {serverError}
          </p>
        )}
        {error ? (
          <div className="text-center px-6">
            <TriangleAlert size={26} className="mx-auto mb-2 text-amber-400" />
            <p className="text-sm text-white/80">{error}</p>
            <p className="text-[10px] text-white/35 mt-3">{t('smartSource.tryRetryOrAnotherEpisode')}</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => {
                setError(''); setLoading(true);
                if (onRetry) onRetry(ref.current?.currentTime || 0); else setReloadKey((k) => k + 1);
              }}
                className="h-9 px-4 rounded-xl text-white text-xs font-black" style={{ background: ACCENT }}>
                {t('smartSource.retry')}
              </button>
              {onServerFailed && (
                <button type="button" onClick={() => { setError(''); setLoading(true); onServerFailed(); }}
                  className="h-9 px-4 rounded-xl text-white/85 text-xs font-bold bg-white/10 border border-white/15">
                  {t('smartSource.tryAnotherServer')}
                </button>
              )}
              {onOpenSource && (
                <button type="button" onClick={onOpenSource}
                  className="h-9 px-4 rounded-xl text-white/85 text-xs font-bold bg-white/10 border border-white/15">
                  {t('smartSource.openSourcePlayer')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div
              ref={playerRef}
              dir="ltr"
              className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black"
              onPointerMove={() => bumpHud()}
            >
              {(media?.poster || media?.imageUrl) && (
                <img src={media.poster || media.imageUrl} alt="" aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-3xl" />
              )}
              <video
                ref={ref}
                controls={false}
                autoPlay
                playsInline
                preload="metadata"
                poster={media?.poster || media?.imageUrl || undefined}
                className="relative h-full w-full bg-transparent object-contain"
                onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
                onDurationChange={(e) => setTotal(Number(e.currentTarget.duration) || 0)}
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  setTotal(Number(el.duration) || 0);
                  setVolume(el.volume);
                  setMuted(el.muted);
                }}
                onProgress={(e) => {
                  const el = e.currentTarget;
                  const ranges = el.buffered;
                  if (ranges?.length && el.duration) setBuffered((ranges.end(ranges.length - 1) / el.duration) * 100);
                }}
                onVolumeChange={(e) => {
                  setVolume(e.currentTarget.volume);
                  setMuted(e.currentTarget.muted);
                }}
                onPlay={() => { setPaused(false); bumpHud(true); }}
                onPause={() => { setPaused(true); setHud(true); }}
                onEnded={() => { setPaused(true); setHud(true); }}
              >
                {trackList.map((track, index) => (
                  <track key={`${track.file}-${index}`} kind="captions" src={track.url}
                    srcLang={track.lang || 'ar'} label={track.label || `CC ${index + 1}`}
                    default={track.default || index === 0} />
                ))}
              </video>

              {/* Gesture surface: tap shows controls, double-tap seeks, mouse double-click toggles fullscreen. */}
              {!loading && (
                <div
                  className="absolute inset-0 z-[5] touch-none"
                  onPointerDown={onSurfaceDown}
                  onPointerMove={onSurfaceMove}
                  onPointerUp={onSurfaceUp}
                  onPointerCancel={cancelSurface}
                  onPointerLeave={cancelSurface}
                />
              )}

              <AnimatePresence>
                {seekFx && (
                  <motion.div
                    key={`${seekFx.side}-${seekFx.total}`}
                    initial={{ opacity: 0, scale: 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                    className={`pointer-events-none absolute top-1/2 z-[15] flex h-16 w-16 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-white/15 bg-black/55 text-white shadow-[0_0_30px_rgba(220,20,60,.25)] backdrop-blur-md ${seekFx.side === 'left' ? 'left-5' : 'right-5'}`}
                  >
                    <span className="text-[10px] font-black tabular-nums">
                      {seekFx.total > 0 ? '+' : ''}{seekFx.total}s
                    </span>
                    {seekFx.side === 'left' ? <RotateCcw size={18} style={{ color: ACCENT }} /> : <RotateCw size={18} style={{ color: ACCENT }} />}
                  </motion.div>
                )}
              </AnimatePresence>

              {autoplayMuted && !loading && !paused && (
                <button type="button" onClick={() => { const el = ref.current; if (el) { el.muted = false; setMuted(false); } setAutoplayMuted(false); }}
                  className="absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full border border-white/20 bg-black/75 px-4 py-2 text-[11px] font-black text-white backdrop-blur">
                  {t('videoPlayer.unmute')}
                </button>
              )}

              <AnimatePresence>
                {!loading && paused && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, scale: 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.82 }}
                    transition={{ type: 'spring', stiffness: 440, damping: 26 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={togglePlay}
                    aria-label={t('smartSource.tapToPlay')}
                    className="absolute inset-0 z-[12] m-auto flex h-[72px] w-[72px] items-center justify-center rounded-full text-white shadow-[0_18px_45px_-12px_rgba(220,20,60,.9)]"
                    style={{ background: `${ACCENT}e6` }}
                  >
                    <Play size={30} fill="currentColor" className="translate-x-0.5" />
                  </motion.button>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {(hud || paused) && !loading && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="pointer-events-none absolute inset-0 z-[20]"
                  >
                    <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/65 to-transparent" />
                    <div
                      className="pointer-events-auto absolute inset-x-0 bottom-0 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-16 sm:px-6 sm:pb-5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="relative mb-2 flex h-5 items-center">
                        <div className="relative h-1.5 w-full rounded-full bg-white/20">
                          <div className="absolute inset-y-0 left-0 rounded-full bg-white/25 transition-[width] duration-150" style={{ width: `${Math.max(progress, buffered)}%` }} />
                          <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-100" style={{ width: `${progress}%`, background: `linear-gradient(90deg, ${ACCENT}, #ff5a6e)` }} />
                          <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-lg transition-transform duration-150 group-hover:scale-125" style={{ left: `${progress}%`, boxShadow: `0 0 0 4px ${ACCENT}` }} />
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(1, total)}
                          step={0.1}
                          value={Math.min(now, Math.max(1, total))}
                          onChange={(e) => seekTo(Number(e.target.value))}
                          onPointerDown={() => bumpHud(true)}
                          aria-label={t('videoPlayer.progress')}
                          aria-valuetext={`${formatClock(now)} / ${formatClock(total)}`}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1 gap-y-1.5 sm:gap-2">
                        <button type="button" onClick={togglePlay} aria-label={paused ? t('videoPlayer.play') : t('videoPlayer.pause')}
                          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-white shadow-[0_12px_30px_-12px_rgba(220,20,60,.9)] transition-transform active:scale-95"
                          style={{ background: ACCENT }}>
                          {paused ? <Play size={21} fill="currentColor" className="translate-x-0.5" /> : <Pause size={21} fill="currentColor" />}
                        </button>
                        <PlayerButton label={t('videoPlayer.seekBack10')} onClick={() => seekBy(-10)}>
                          <SeekBadge forward={false} seconds={10} />
                        </PlayerButton>
                        <PlayerButton label={t('videoPlayer.seekFwd10')} onClick={() => seekBy(10)}>
                          <SeekBadge forward seconds={10} />
                        </PlayerButton>

                        <div className="hidden items-center gap-1.5 md:flex">
                          <PlayerButton label={t('videoPlayer.volume')} onClick={toggleMute}>
                            {muted || volume === 0 ? <VolumeX size={18} style={{ color: ACCENT }} /> : <Volume2 size={18} style={{ color: ACCENT }} />}
                          </PlayerButton>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={muted ? 0 : volume}
                            onChange={(e) => applyVolume(Number(e.target.value))}
                            aria-label={t('videoPlayer.volume')}
                            className="h-1 w-20 cursor-pointer"
                            style={{ accentColor: ACCENT }}
                          />
                        </div>
                        <PlayerButton label={t('videoPlayer.volume')} onClick={toggleMute} className="md:hidden">
                          {muted || volume === 0 ? <VolumeX size={18} style={{ color: ACCENT }} /> : <Volume2 size={18} style={{ color: ACCENT }} />}
                        </PlayerButton>

                        <span className="ms-0.5 flex-shrink-0 rounded-md border border-white/10 bg-black/35 px-1.5 py-1 text-[10px] font-bold tabular-nums text-white/85 backdrop-blur" dir="ltr">
                          {formatClock(now)}<span className="mx-0.5 text-white/25">/</span>{formatClock(total)}
                        </span>

                        <div className="hidden flex-1 sm:block" />

                        <div className="order-last flex w-full items-center justify-between gap-1 sm:order-none sm:w-auto sm:justify-start sm:contents">
                        <button type="button" onClick={() => onPrevEpisode?.()} disabled={!hasPrev}
                          title={t('videoPlayer.previous')} aria-label={t('videoPlayer.previous')}
                          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30">
                          <SkipBack size={17} />
                        </button>
                        <button type="button" onClick={() => onNextEpisode?.()} disabled={!hasNext}
                          title={t('videoPlayer.next')} aria-label={t('videoPlayer.next')}
                          className="flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[10.5px] font-black text-white/85 transition-colors hover:bg-white/10 disabled:opacity-30">
                          <SkipForward size={17} />
                          <span className="hidden md:inline">{t('videoPlayer.next')}</span>
                        </button>
                        <button type="button" onClick={() => (onBack || onClose)?.()}
                          title={t('videoPlayer.episodesList')} aria-label={t('videoPlayer.episodesList')}
                          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white">
                          <List size={18} />
                        </button>
                        {trackList.length > 0 && (
                          <button type="button" onClick={cycleCaption}
                            title={t('videoPlayer.subtitles')} aria-label={t('videoPlayer.subtitles')}
                            className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-white/10 ${captionIdx >= 0 ? '' : 'text-white/45'}`}
                            style={captionIdx >= 0 ? { color: ACCENT } : undefined}>
                            <Captions size={19} />
                          </button>
                        )}
                        <button type="button" onClick={() => { setPanel('quality'); bumpHud(true); }}
                          title={t('videoPlayer.quality')} aria-label={t('videoPlayer.quality')}
                          className="flex h-9 flex-shrink-0 items-center gap-1 rounded-lg px-1.5 text-[10px] font-black text-white/80 transition-colors hover:bg-white/10 hover:text-white">
                          <span className="hidden sm:inline">{qualityLabel}</span>
                          <SlidersHorizontal size={17} className="sm:hidden" />
                        </button>
                        </div>
                        <PlayerButton label={t('videoPlayer.settings')} onClick={() => { setPanel('settings'); bumpHud(true); }} active={panel === 'settings'}>
                          <Settings size={18} />
                        </PlayerButton>
                        <PlayerButton label={t('videoPlayer.fullscreen')} onClick={toggleFullscreen}>
                          {fullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
                        </PlayerButton>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {panel && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={{ duration: 0.18 }}
                    className="absolute bottom-[92px] right-3 z-[48] w-[min(360px,calc(100vw-24px))] max-h-[70vh] overflow-y-auto rounded-2xl border border-white/12 bg-[#0b0b0f]/95 p-4 text-white shadow-2xl backdrop-blur-2xl"
                    dir={dir}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-sm font-black">{panel === 'quality' ? t('videoPlayer.quality') : t('videoPlayer.playerSettings')}</p>
                      <button type="button" onClick={() => setPanel(null)} className="text-white/45 hover:text-white" aria-label={t('videoPlayer.close')}>
                        <X size={16} />
                      </button>
                    </div>

                    {servers.length > 1 && (
                      <div className="mb-4">
                        <p className="mb-1.5 text-[10.5px] font-bold text-white/45">{t('smartSource.tryAnotherServer')}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {servers.map((server, index) => {
                            const active = server.key === media.currentServerKey;
                            const busy = serverBusyKey === server.key;
                            return (
                              <button key={server.key || index} type="button" disabled={busy}
                                onClick={() => onPickServer?.(server)}
                                className={`h-8 rounded-lg px-2.5 text-[10px] font-black transition-colors ${active ? 'text-white' : 'bg-white/10 text-white/65 hover:text-white'}`}
                                style={active ? { background: ACCENT } : undefined}>
                                {busy ? <Loader2 size={12} className="inline-block animate-spin" /> : (server.shortLabel || `${lang === 'ar' ? 'سيرفر' : 'Server'} ${index + 1}`)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {levels.length > 1 && (
                      <div className="mb-4">
                        <p className="mb-1.5 text-[10.5px] font-bold text-white/45">{t('videoPlayer.quality')}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {qualityOptions.map((option) => (
                            <button key={option.id} type="button" onClick={() => changeQuality(option.id)}
                              className={`h-8 rounded-lg px-2.5 text-[10px] font-black transition-colors ${quality === option.id ? 'text-white' : 'bg-white/10 text-white/65 hover:text-white'}`}
                              style={quality === option.id ? { background: ACCENT } : undefined}>
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mb-4">
                      <p className="mb-1.5 text-[10.5px] font-bold text-white/45">{t('videoPlayer.playbackSpeed')}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {[1, 1.25, 1.5, 2].map((value) => (
                          <button key={value} type="button"
                            onClick={() => { if (ref.current) ref.current.playbackRate = value; setSpeed(value); bumpHud(true); }}
                            className={`h-8 rounded-lg px-2.5 text-[10px] font-black transition-colors ${speed === value ? 'text-white' : 'bg-white/10 text-white/65 hover:text-white'}`}
                            style={speed === value ? { background: ACCENT } : undefined}>
                            {value}x
                          </button>
                        ))}
                      </div>
                    </div>

                    {trackList.length > 0 && (
                      <div className="mb-4">
                        <p className="mb-1.5 text-[10.5px] font-bold text-white/45">{t('videoPlayer.subtitles')}</p>
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => applyCaption(-1)}
                            className={`h-8 rounded-lg px-2.5 text-[10px] font-black transition-colors ${captionIdx < 0 ? 'text-white' : 'bg-white/10 text-white/65 hover:text-white'}`}
                            style={captionIdx < 0 ? { background: ACCENT } : undefined}>
                            {t('videoPlayer.noSubtitle')}
                          </button>
                          {trackList.map((track, index) => (
                            <button key={`${track.url}-${index}`} type="button" onClick={() => applyCaption(index)}
                              className={`h-8 rounded-lg px-2.5 text-[10px] font-black transition-colors ${captionIdx === index ? 'text-white' : 'bg-white/10 text-white/65 hover:text-white'}`}
                              style={captionIdx === index ? { background: ACCENT } : undefined}>
                              {track.label || track.lang || `CC ${index + 1}`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                      {canPip && (
                        <button type="button" onClick={togglePip}
                          className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[10.5px] font-black ${pip ? 'bg-white/15 text-white' : 'bg-white/[0.07] text-white/70 hover:text-white'}`}>
                          <PictureInPicture2 size={15} /> {t('videoPlayer.pip')}
                        </button>
                      )}
                      <button type="button" onClick={onClose}
                        className="flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.07] px-2.5 text-[10.5px] font-black text-white/70 hover:text-white">
                        <X size={15} /> {t('smartSource.exitPlayer')}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {endCard && (
                <div className="absolute inset-0 z-[40] flex items-center justify-center bg-black/75 px-5 backdrop-blur-sm">
                  <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#111216] p-5 text-center shadow-2xl" dir="auto">
                    {endCard.next ? (
                      <>
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">{t('smartSource.upNext')}</p>
                        <p className="mt-2 text-lg font-black text-white">{t('episodeList.episodeLabel', { n: Number(episodeNumber) + 1 })}</p>
                        {autoNext ? <p className="mt-1 text-[11px] font-bold text-white/55">{t('smartSource.autoNextIn', { n: endCountdown })}</p> : null}
                        <div className="mt-4 flex gap-2">
                          <button type="button" onClick={() => { onNextEpisode?.(); setEndCard(null); }}
                            className="h-11 flex-1 rounded-xl text-xs font-black text-white" style={{ background: ACCENT }}>
                            {t('smartSource.playNow')}
                          </button>
                          <button type="button" onClick={() => setEndCard(null)}
                            className="h-11 flex-1 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-black text-white/75">
                            {t('smartSource.cancel')}
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={28} className="mx-auto text-emerald-400" />
                        <p className="mt-2 text-base font-black text-white">{t('smartSource.allCaughtUp')}</p>
                        <p className="mt-1 text-[11px] text-white/50">{t('smartSource.allCaughtUpHint')}</p>
                        <button type="button" onClick={onClose}
                          className="mt-4 h-11 w-full rounded-xl text-xs font-black text-white" style={{ background: ACCENT }}>
                          {t('smartSource.backToWork')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {loading && (
                <div className="pointer-events-none absolute inset-0 z-[30] flex flex-col items-center justify-center gap-4 bg-black/65 backdrop-blur-sm">
                  <div className="relative flex h-14 w-14 items-center justify-center">
                    <span className="absolute inset-0 rounded-full border-2 border-white/10" />
                    <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent" style={{ borderTopColor: ACCENT }} />
                    <Play size={20} className="translate-x-0.5" style={{ color: ACCENT }} fill="currentColor" />
                  </div>
                  <p className="text-xs font-bold text-white/70">{t('smartSource.startingPlayer')}</p>
                  <span className="relative h-1 w-44 overflow-hidden rounded-full bg-white/10">
                    <span className="absolute inset-y-0 w-1/2 animate-pulse rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${ACCENT}, transparent)` }} />
                  </span>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </StageShell>
  );
}

// No top navigation and no popups: an embed must never replace My Zord or
// open extra tabs. Presentation is allowed for fullscreen playback.
const PLAYER_SANDBOX = 'allow-scripts allow-same-origin allow-presentation';

function PlayerFrame({ src, title, className, style }) {
  const { t } = useLang();
  const [loaded, setLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    setLoaded(false);
    setTimedOut(false);
    const timer = setTimeout(() => setTimedOut(true), 8000);
    return () => clearTimeout(timer);
  }, [src]);
  return (
    <div className={`relative ${className || ''}`} style={style}>
      <iframe
        key={src}
        src={src}
        title={title}
        allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
        referrerPolicy="no-referrer"
        sandbox={PLAYER_SANDBOX}
        onLoad={() => setLoaded(true)}
        className="w-full h-full"
      />
      {!loaded && !timedOut && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black text-white/60 pointer-events-none">
          <Loader2 size={24} className="animate-spin" style={{ color: ACCENT }} />
          <p className="text-xs">{t('smartSource.startingPlayer')}</p>
        </div>
      )}
      {!loaded && timedOut && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black px-6 text-center text-white/70">
          <p className="text-sm font-bold text-white">{t('smartSource.cannotPlayHere')}</p>
          <a href={src} target="_blank" rel="noreferrer" className="h-10 px-4 rounded-xl text-xs font-black text-white inline-flex items-center gap-2" style={{ background: ACCENT }}>
            <ExternalLink size={14} /> {t('smartSource.openInBrowser')}
          </a>
        </div>
      )}
    </div>
  );
}

// A source player can call top.location on a tap. The app owns the top
// window, so keep the browser's native leave guard active while it is open;
// this prevents the source page from replacing My Zord.
function useSourceNavigationGuard() {
  useEffect(() => {
    const guard = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, []);
}

function SmartEmbed({ media, onClose, onBack, title }) {
  const { t } = useLang();
  useSourceNavigationGuard();
  return (
    <StageShell title={title} subtitle={t('smartSource.embedSubtitle')} onClose={onClose} onBack={onBack}
      onMini={() => { if (openMiniScreen({ url: media.url, title, subtitle: t('smartSource.embedSubtitle') })) onClose?.(); }}>
      <div className="flex-1 bg-black min-h-0">
        <PlayerFrame key={media.url} src={media.url} title={title} className="w-full h-full bg-black" />
      </div>
    </StageShell>
  );
}

function SmartExternal({ media, onClose, onBack, title, target, sourceName = '', officialLinks = [], onRetry = null }) {
  const { t } = useLang();
  const fallbackKind = media?.searchFallback ? 'search' : 'episode';
  const sourceLabel = sourceName || t('smartSource.sourceWord');
  const primaryLabel = fallbackKind === 'search'
    ? t('smartSource.openSourceSearchNamed', { source: sourceLabel })
    : t('smartSource.openEpisodeOnSource', { source: sourceLabel });
  const official = (Array.isArray(officialLinks) ? officialLinks : []).filter((link) => link?.url).slice(0, 3);
  const youtubeQuery = encodeURIComponent(`${title || ''} ${target != null ? `episode ${target}` : ''}`.trim());
  return (
    <StageShell title={title} subtitle={t('smartSource.cannotPlayInAppSubtitle')} onClose={onClose} onBack={onBack}
      onMini={() => { if (openMiniScreen({ url: media.url, title, subtitle: t('smartSource.cannotPlayInAppSubtitle') })) onClose?.(); }}>
      <div className="flex-1 flex items-center justify-center bg-black px-6">
        <div className="w-full max-w-sm text-center">
          <ExternalLink size={30} className="mx-auto mb-3 text-white/50" />
          <p className="text-sm font-black text-white">
            {fallbackKind === 'search' ? t('smartSource.searchFallbackTitle') : t('smartSource.episodeFallbackTitle')}
          </p>
          <p className="text-[11px] text-white/45 mt-2 leading-relaxed">
            {fallbackKind === 'search' ? t('smartSource.searchFallbackHint') : t('smartSource.episodeFallbackHint')}
          </p>
          {target != null ? (
            <p className="mt-2 text-[10px] font-bold text-white/30">{t('smartSource.linkPinnedToEpisode', { n: target })}</p>
          ) : null}
          <a href={media.url} target="_blank" rel="noreferrer"
            className="mt-4 inline-flex w-full items-center justify-center gap-2 h-11 px-4 rounded-xl text-xs font-black text-white"
            style={{ background: ACCENT }}>
            <ExternalLink size={15} /> {primaryLabel}
          </a>
          {onRetry ? (
            <button type="button" onClick={onRetry}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 h-10 px-4 rounded-xl border border-white/15 bg-white/[0.06] text-[11px] font-black text-white/80">
              <RotateCcw size={14} /> {t('smartSource.retryInApp')}
            </button>
          ) : null}
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {official.map((link) => (
              <a key={link.id || link.url} href={link.url} target="_blank" rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[10px] font-bold text-white/65">
                {link.label || link.site || 'Official'}
              </a>
            ))}
            {youtubeQuery ? (
              <a href={`https://www.youtube.com/results?search_query=${youtubeQuery}`} target="_blank" rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[10px] font-bold text-white/65">
                <Search size={11} /> YouTube
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </StageShell>
  );
}

function SmartFocus({ media, onClose, onBack, title }) {
  const { t } = useLang();
  useSourceNavigationGuard();
  const [offset, setOffset] = useState(() => Math.max(0, Number(media?.focusOffset) || 0));
  const move = (d) => setOffset((v) => {
    const next = Math.max(0, Math.min(1400, v + d));
    try { localStorage.setItem('zord_focus_offset', String(next)); } catch { /* ignore */ }
    return next;
  });
  return (
    <StageShell title={title} subtitle={t('smartSource.focusSubtitle')} onClose={onClose} onBack={onBack}
      onMini={() => { if (openMiniScreen({ url: media.url, title, subtitle: t('smartSource.focusSubtitle') })) onClose?.(); }}>
      <div className="flex-1 relative min-h-0 overflow-hidden bg-black">
        <PlayerFrame key={media.url} src={media.url} title={title}
          className="absolute top-0 right-0 w-full border-0 bg-black"
          style={{ height: `calc(100dvh + ${offset}px)`, transform: `translateY(-${offset}px)` }} />
      </div>
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-black/75 border border-white/15 px-2 py-1.5 backdrop-blur"
        dir="ltr">
        <button onClick={() => move(-50)} className="w-8 h-8 rounded-full bg-white/10 text-white text-xs font-black" aria-label={t('smartSource.up')}>↑</button>
        <button onClick={() => move(50)} className="w-8 h-8 rounded-full bg-white/10 text-white text-xs font-black" aria-label={t('smartSource.down')}>↓</button>
        <button onClick={() => move(-offset)} className="h-8 px-2 rounded-full bg-white/10 text-white/70 text-[10px] font-bold">{t('smartSource.resetAdjust')}</button>
      </div>
    </StageShell>
  );
}

const canFocus = canFocusUrl;

// Prefer the source site's own player over My Zord's <video> player. A page
// that yielded a direct video is still the episode page; when that page is one
// of the sites whose player we can crop reliably, use it instead of the native
// player. External-only sources get the explicit open-in-browser panel.
function sourcePlayerMedia(media, source) {
  if (!media || media.kind !== 'video') return media;
  // A resolved stream is the player; its page URL is only provenance.
  if (media.direct) return media;
  const pageUrl = media.pageUrl || '';
  if (!pageUrl || pageUrl === media.url) return media;
  if (canFocus(pageUrl)) {
    return { kind: 'focus', url: pageUrl, pageUrl, focusOffset: source?.focusOffset || 0 };
  }
  return { kind: 'external', url: pageUrl, pageUrl };
}

export default function SmartSource({ open, source, sources = [], auto = false, target, chapterUrl = '', chapters: initialChapters = [], kind = 'manga', title = '', titles = [], preferLang = 'ar', malId = '', imageUrl = '', episodeDuration = 0, episodeTotal = 0, officialLinks = [], onEpisodeNavigate = null, onClose, onComplete, onLangChange }) {
  const { t } = useLang();
  const [step, setStep] = useState('search');       // search | works | chapters | media
  const [activeSource, setActiveSource] = useState(source || null);
  const [autoStatus, setAutoStatus] = useState('');
  const [autoLoading, setAutoLoading] = useState(false);
  const [autoError, setAutoError] = useState('');
  const [works, setWorks] = useState([]);
  const [chapters, setChapters] = useState(initialChapters);
  const [moreUrl, setMoreUrl] = useState('');
  const [chapterIndex, setChapterIndex] = useState(-1);
  const [media, setMedia] = useState(null);
  const [reader, setReader] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [chQuery, setChQuery] = useState('');
  const [chShown, setChShown] = useState(120);
  const [serverBusyKey, setServerBusyKey] = useState('');
  const [serverError, setServerError] = useState('');
  const mediaRef = useRef(media);
  const triedServersRef = useRef(new Set());
  mediaRef.current = media;
  const alive = useRef(true);
  const runId = useRef(0);
  const autoAbortRef = useRef(null);
  const resolveAutoRef = useRef(null);
  const stepRef = useRef(step);
  const chaptersRef = useRef(chapters);
  const knownChaptersRef = useRef(initialChapters);
  const onCloseRef = useRef(onClose);
  stepRef.current = step;
  chaptersRef.current = chapters;
  knownChaptersRef.current = initialChapters;
  onCloseRef.current = onClose;

  // Where the viewer was (video time / manga page) just before a language
  // switch, so re-resolving in the other language can reopen at the same
  // spot instead of restarting from the beginning. Cleared whenever the
  // target episode/chapter itself changes (a deliberate new pick), kept
  // only across a preferLang-only change (the language-switch button).
  const savedResume = useMemo(() => {
    const c = getContinueFor(kind === 'anime' ? 'anime' : 'manga', String(malId || ''));
    if (!c || String(c.number) !== String(target)) return { time: 0, page: 0 };
    return { time: Number(c.time) || 0, page: Number(c.page) || 0 };
  }, [kind, malId, target]);
  const resumeRef = useRef(savedResume);
  const lastTimeRef = useRef(savedResume.time);
  const lastPageRef = useRef(savedResume.page);
  const prevKeyRef = useRef({ target, preferLang });
  useEffect(() => {
    const prev = prevKeyRef.current;
    const sameTarget = prev.target === target;
    const langOnlyChange = sameTarget && prev.preferLang !== preferLang;
    if (!langOnlyChange) resumeRef.current = savedResume;
    prevKeyRef.current = { target, preferLang };
  }, [target, preferLang, savedResume]);

  const switchLang = useCallback((lang) => {
    const next = lang === 'ar' || lang === 'en' ? lang : (preferLang === 'ar' ? 'en' : 'ar');
    resumeRef.current = { time: lastTimeRef.current, page: lastPageRef.current };
    onLangChange?.(next);
  }, [preferLang, onLangChange]);

  const isManga = kind !== 'anime';
  const goEpisode = useCallback((n) => {
    if (!n || n < 1 || !onEpisodeNavigate) return;
    onEpisodeNavigate(n);
  }, [onEpisodeNavigate]);
  const targetNum = Number(target) || 0;
  const totalForNav = Math.max(Number(episodeTotal) || 0, targetNum, chapters.length || 0);
  const hasPrevEpisode = targetNum > 1;
  const hasNextEpisode = totalForNav > 0 ? targetNum < totalForNav : targetNum > 0;

  const sourceList = useMemo(() => (sources.length ? sources : (source ? [source] : [])), [sources, source]);
  const sourceKey = sourceList.map((item) => item.key).join(',');
  const titlesKey = useMemo(() => (Array.isArray(titles) ? titles.join('\u0001') : ''), [titles]);
  const shownMedia = useMemo(() => sourcePlayerMedia(media, activeSource), [media, activeSource]);
  const sourceSearchUrl = useMemo(() => {
    const src = activeSource || sourceList[0];
    if (!src) return '';
    try { return src.url?.(title) || src.base || ''; } catch { return src.base || ''; }
  }, [activeSource, sourceList, title]);

  const markComplete = useCallback((number) => {
    const n = number ?? target;
    if (n == null || n === '') return;
    onComplete?.(isManga ? 'manga' : 'anime', n);
  }, [isManga, onComplete, target]);

  const markServer = useCallback((list, key) => (Array.isArray(list) ? list.map((server) => ({
    ...server,
    current: server.key === key,
  })) : []), []);

  const applyServerStream = useCallback((server, next) => {
    resumeRef.current = { time: lastTimeRef.current || 0, page: lastPageRef.current || 0 };
    setServerError('');
    setMedia((prev) => {
      if (!prev) return prev;
      const servers = markServer(prev.servers, server.key).map((item) => (
        item.key === server.key
          ? { ...item, url: next.url, type: next.type, direct: true }
          : item
      ));
      return {
        ...prev,
        ...next,
        direct: true,
        pageUrl: server.watchUrl || prev.pageUrl,
        currentServerKey: server.key,
        servers,
      };
    });
  }, [markServer]);

  const pickServer = useCallback(async (server) => {
    const current = mediaRef.current;
    if (!current || !server || server.key === current.currentServerKey) return false;
    setServerError('');
    if (server.url && server.url !== current.url) {
      applyServerStream(server, { url: server.url, type: server.type || 'hls', pageUrl: server.watchUrl || current.pageUrl });
      return true;
    }
    if (!server.watchUrl) {
      setServerError(t('smartSource.serverUnavailable'));
      return false;
    }
    setServerBusyKey(server.key);
    try {
      const next = await resolveAnime4upServer({ watchUrl: server.watchUrl });
      if (!next?.url) throw new Error(t('smartSource.serverUnavailable'));
      applyServerStream(server, next);
      return true;
    } catch (e) {
      setServerError(e?.message || t('smartSource.serverUnavailable'));
      return false;
    } finally {
      setServerBusyKey('');
    }
  }, [applyServerStream, t]);

  const pickNextServer = useCallback(async (failedKey) => {
    const current = mediaRef.current;
    if (!current || !Array.isArray(current.servers)) return false;
    triedServersRef.current.add(failedKey || current.currentServerKey);
    for (const server of current.servers) {
      if (!server || triedServersRef.current.has(server.key)) continue;
      triedServersRef.current.add(server.key);
      if (await pickServer(server)) return true;
    }
    return false;
  }, [pickServer]);

  const onServerFailed = useCallback(() => {
    return pickNextServer(mediaRef.current?.currentServerKey);
  }, [pickNextServer]);

  useEffect(() => {
    triedServersRef.current = new Set();
    setServerError('');
  }, [kind, malId, target]);

  const saveMangaProgress = useCallback((page, total, chapter) => {
    lastPageRef.current = page;
    if (!malId) return;
    const number = chapter?.number ?? chapters[chapterIndex]?.number ?? target;
    saveContinue({ type: 'manga', malId: String(malId), title, imageUrl, unit: 'chapter', number, page, pages: total, chaptersTotal: chapters?.length || undefined });
  }, [malId, title, imageUrl, chapters, chapterIndex, target]);

  // A source that plays inside an iframe cannot report video progress, but the
  // work should still appear in «تابع» as soon as it is opened.
  useEffect(() => {
    if (!open || target == null || target === '') return;
    if (isManga) {
      ensureContinue({ type: 'manga', malId: String(malId), title, imageUrl, unit: 'chapter', number: target, page: 0, pages: 1, chaptersTotal: chapters?.length || undefined });
    } else {
      ensureContinue({ type: 'anime', malId: String(malId), title, imageUrl, unit: 'episode', number: target, time: 0, duration: episodeDuration || 0, episodesTotal: chapters?.length || undefined });
    }
  }, [open, target, isManga, malId, title, imageUrl, episodeDuration]);

  const saveEpisodeProgress = useCallback((time, duration) => {
    lastTimeRef.current = time;
    if (!malId) return;
    saveContinue({
      type: 'anime', malId: String(malId), title, imageUrl, unit: 'episode',
      number: target ?? 1, time: Math.max(0, Math.floor(time)), duration: Math.max(0, Math.floor(duration)),
      episodesTotal: chapters?.length || undefined,
    });
  }, [malId, title, imageUrl, target]);

  const run = useCallback(async (fn) => {
    const id = ++runId.current;
    setLoading(true);
    setError('');
    try {
      const result = await fn();
      if (alive.current && id === runId.current) return result;
    } catch (e) {
      if (alive.current && id === runId.current) setError(e?.message || t('smartSource.failedToFetchPage'));
    } finally {
      if (alive.current && id === runId.current) setLoading(false);
    }
    return null;
  }, []);

  const resolveSearch = useCallback(async (src = activeSource) => {
    if (!src) return false;
    const lookupUrl = src.url(title);
    const found = await run(async () => {
      const read = async (url) => {
        const html = await smartPage(url);
        return { html, list: findWorkLinks(html, url, title) };
      };

      let { html, list } = await read(lookupUrl);

      // A domain move / portal page: follow the link to the real site.
      if (!list.length) {
        const entry = findSiteEntry(html, lookupUrl);
        if (entry) {
          const target = new URL(entry);
          target.pathname = '/';
          target.search = `?s=${encodeURIComponent(title)}`;
          ({ list } = await read(target.href));
          if (list.length) return list;
          ({ html } = await read(target.href));
        }
      }

      // Last resort: use the site's own search form.
      if (!list.length) {
        const origin = new URL(lookupUrl).origin;
        for (const home of [origin, `${origin}/`]) {
          try {
            const homePage = await smartPage(home);
            const entry = findSiteEntry(homePage, home);
            const base = entry || home;
            const formUrl = findSearchFormUrl(homePage, base, title)
              || (entry ? findSearchFormUrl(await smartPage(entry), entry, title) : '');
            if (formUrl) {
              ({ list } = await read(formUrl));
              if (list.length) return list;
            }
          } catch { /* try next */ }
        }
      }

      if (!list.length) throw new Error(t('smartSource.workNotFound'));
      return list;
    });
    if (!found) return false;
    const visible = found.filter((work) => !isBlocked(work));
    if (!visible.length) throw new Error(t('smartSource.noResultsForSearch'));
    setWorks(visible);
    setStep('works');
    if (visible.length === 1 && visible[0].score >= 0.8) openWork(visible[0]);
    return true;
  }, [run, activeSource, title]);

  const openWork = useCallback(async (work) => {
    const result = await run(async () => {
      const html = await smartPage(work.url, activeSource?.workPageOpts || {});
      let list = findChapters(html, work.url, kind);
      // Some manga sites render only the first ~20 chapters and link to a
      // full list. Read that page too so the whole work is available.
      const allUrl = findAllChaptersUrl(html, work.url);
      if (allUrl && list.length < 80) {
        try {
          const allHtml = await smartPage(allUrl);
          const all = findChapters(allHtml, allUrl, kind);
          if (all.length > list.length) list = all;
        } catch { /* keep the first page list */ }
      }
      if (list.length) return { chapters: list, moreUrl: findNextPage(html, work.url) };
      const found = extractMedia(html, work.url, kind);
      if (found.kind === 'none' && kind === 'anime' && canFocus(work.url)) return { media: { kind: 'focus', url: work.url, pageUrl: work.url }, work };
      return { media: found, work };
    });
    if (!result) return;
    if (result.chapters) {
      setChapters(result.chapters);
      setMoreUrl(result.moreUrl || '');
      setChShown(120);
      setStep('chapters');
    } else {
      setMedia(result.media);
      setStep('media');
    }
  }, [kind, run]);

  const loadMoreChapters = useCallback(async () => {
    if (!moreUrl) return;
    const result = await run(async () => {
      const html = await smartPage(moreUrl);
      return { list: findChapters(html, moreUrl, kind), next: findNextPage(html, moreUrl) };
    });
    if (!result) return;
    setChapters((prev) => {
      const seen = new Set(prev.map((c) => c.url));
      return [...prev, ...result.list.filter((c) => !seen.has(c.url))]
        .sort((a, b) => (b.number ?? -1) - (a.number ?? -1));
    });
    setMoreUrl(result.next);
  }, [kind, moreUrl, run]);

  const loadChapter = useCallback(async (chapter, index, sourceOverride = null, fallback = false) => {
    triedServersRef.current = new Set();
    setServerError('');
    const currentSource = sourceOverride || activeSource;
    const result = await run(async () => {
      if (kind === 'anime' && malId && chapter?.number != null) {
        const direct = await resolveAnime4upStream({ malId, episode: chapter.number });
        if (direct) return direct;
      }
      if (kind === 'anime' && currentSource?.key === 'anime4up') {
        throw new Error(t('smartSource.noPlayableServer'));
      }
      const html = await smartPage(chapter.url, currentSource?.chapterPageOpts || {});
      const found = extractMedia(html, chapter.url, kind);
      if (found.kind === 'none') {
        // Other anime sources can still be shown in the focused player.
        if (kind === 'anime' && canFocus(chapter.url)) return { kind: 'focus', url: chapter.url, pageUrl: chapter.url };
        if (currentSource?.external) return { kind: 'external', url: chapter.url, pageUrl: chapter.url };
        throw new Error(mediaError(kind));
      }
      return { ...found, pageUrl: chapter.url };
    });
    if (!result) {
      if (fallback) resolveAutoRef.current?.();
      return;
    }
    const listIndex = index >= 0 ? index : chapters.findIndex((item) => item.url === chapter.url);
    setChapterIndex(listIndex);
    setMedia(result);
    setStep('media');
    if (result.kind === 'pages') {
      setReader({ pages: result.pages, chapter, index: listIndex });
    }
  }, [activeSource, chapters, kind, malId, run, t]);

  const loadManual = useCallback(async () => {
    const url = manual.trim();
    if (!/^https?:\/\//i.test(url)) { setError(t('smartSource.pasteFullLink')); return; }
    const result = await run(async () => {
      const html = await smartPage(url);
      const vnx = kind === 'anime' ? extractVnxStream(html, url) : null;
      if (vnx) return { media: vnx, url };
      const found = extractMedia(html, url, kind);
      if (found.kind === 'none') {
        const list = findChapters(html, url, kind);
        if (list.length) return { chapters: list, url };
        if (kind === 'anime' && canFocus(url)) return { media: { kind: 'focus', url, pageUrl: url }, url };
        if (activeSource?.external) return { media: { kind: 'external', url, pageUrl: url }, url };
        throw new Error(mediaError(kind));
      }
      return { media: { ...found, pageUrl: url }, url };
    });
    if (!result) return;
    if (result.chapters) {
      setChapters(result.chapters);
      setMoreUrl(result.moreUrl || '');
      setChShown(120);
      setStep('chapters');
    } else {
      setMedia(result.media);
      setStep('media');
      if (result.media.kind === 'pages') setReader({ pages: result.media.pages, chapter: { url: result.url, label: title }, index: -1 });
    }
  }, [activeSource, kind, manual, run, title]);

  const resolveAuto = useCallback(async () => {
    if (!sourceList.length) return;
    autoAbortRef.current?.abort();
    const ctrl = new AbortController();
    autoAbortRef.current = ctrl;
    setAutoLoading(true);
    setAutoError('');
    setError('');
    setReader(null);
    setMedia(null);
    triedServersRef.current = new Set();
    setServerError('');
    setStep('search');
    setAutoStatus(t('smartSource.preparingEpisodeChapter'));
    try {
      const result = await resolveAutoSource({
        sources: sourceList,
        title,
        titles,
        kind,
        target,
        malId: String(malId || ''),
        knownChapters: knownChaptersRef.current,
        preferLang,
        onStatus: (message) => { if (alive.current) setAutoStatus(message); },
        signal: ctrl.signal,
      });
      if (!alive.current) return;
      if (!result) {
        const src = sourceList[0];
        let url = '';
        try { url = src?.url?.(title) || src?.base || ''; } catch { url = src?.base || ''; }
        if (url) {
          setActiveSource(src);
          setWorks([]);
          setChapters(knownChaptersRef.current || []);
          setChapterIndex(-1);
          setMedia({ kind: 'external', url, pageUrl: url, searchFallback: true, source: src?.key || '' });
          setStep('media');
          return true;
        }
        setAutoError(t('smartSource.noOpenableVersionFound'));
        return false;
      }
      setActiveSource(result.source);
      setWorks([result.work]);
      setChapters(result.chapters || []);
      const idx = Math.max(0, (result.chapters || []).findIndex((item) => item.url === result.chapter.url));
      setChapterIndex(idx);
      setMedia(result.media);
      setStep('media');
      if (result.media.kind === 'pages') {
        setReader({ pages: result.media.pages, chapter: result.chapter, index: idx });
      }
      return true;
    } catch (e) {
      if (alive.current && !ctrl.signal.aborted) setAutoError(e?.message || t('smartSource.autoSourceFailed'));
      return false;
    } finally {
      if (autoAbortRef.current === ctrl) {
        autoAbortRef.current = null;
        if (alive.current) setAutoLoading(false);
      }
    }
  }, [sourceList, title, titles, kind, target, malId, preferLang]);
  resolveAutoRef.current = resolveAuto;

  // A source that never answers must not leave the player as a dead black
  // screen. Stop the spinner and show the normal retry/manual-link actions.
  useEffect(() => {
    if (!autoLoading) return undefined;
    const id = window.setTimeout(() => {
      if (!alive.current) return;
      setAutoLoading(false);
      setAutoError((prev) => prev || t('smartSource.autoTimeout'));
    }, 20000);
    return () => window.clearTimeout(id);
  }, [autoLoading, t]);

  // One open = one history entry. On /read or /watch the route already is
  // that entry, so adding another marker would make Back need two presses.
  // Elsewhere, add one marker and let Back close the overlay in one step.
  useEffect(() => {
    if (!open) return undefined;
    const immersive = /^\/(read|watch)\//.test(window.location.pathname);
    let pushed = false;
    if (!immersive) {
      try {
        window.history.pushState({ ...(window.history.state || {}), zordSource: true }, '');
        pushed = true;
      } catch { /* ignore */ }
    }
    const onPop = () => { if (alive.current) onCloseRef.current?.(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!pushed) return;
      try {
        if (window.history.state?.zordSource) window.history.back();
      } catch { /* ignore */ }
    };
  }, [open]);

  // Embedded players are cross-origin, so exact playback time is unavailable.
  // Track visible watch time against the episode duration and complete near the
  // ending window instead of leaving these episodes permanently unmarked.
  useEffect(() => {
    if (!open || step !== 'media' || !isManga) return undefined;
    if (!['embed', 'focus'].includes(shownMedia?.kind)) return undefined;
    const duration = Math.max(60, Number(episodeDuration) || 24 * 60);
    let watchedMs = 0;
    let last = Date.now();
    let done = false;
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState !== 'hidden') watchedMs += now - last;
      last = now;
      const elapsed = watchedMs / 1000;
      saveEpisodeProgress(elapsed, duration);
      if (!done && elapsed >= duration * 0.90) { done = true; markComplete(target); }
    };
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, [open, step, isManga, shownMedia?.kind, episodeDuration, saveEpisodeProgress, markComplete, target]);

  useEffect(() => {
    alive.current = true;
    if (!open || !sourceList.length) return undefined;
    setStep('search'); setWorks([]); setChapters(initialChapters); setMoreUrl(''); setChapterIndex(-1);
    setMedia(null); setReader(null); setError(''); setManual(''); setShowManual(false);
    setAutoError(''); setAutoStatus('');
    if (auto) {
      setActiveSource(sourceList[0]);
      if (chapterUrl) {
        loadChapter({ url: chapterUrl, label: title, number: target }, -1, sourceList[0], true);
      } else {
        resolveAuto();
      }
    } else {
      setActiveSource(source);
      resolveSearch(source);
    }
    return () => {
      alive.current = false;
      runId.current += 1;
      autoAbortRef.current?.abort();
      autoAbortRef.current = null;
    };
  }, [open, sourceKey, title, titlesKey, kind, auto, target, chapterUrl, preferLang]);


  useEffect(() => { if (!open) { setReader(null); setMedia(null); } }, [open]);

  if (!open || !sourceList.length) return null;

  if (reader) {
    const list = chapters.length ? chapters : [reader.chapter];
    const idx = reader.index >= 0 ? reader.index : 0;
    return (
      <MangaReader
        pages={reader.pages}
        genres={[]}
        chapterNumber={reader.chapter?.number ?? ''}
        currentChapter={idx + 1}
        activeChapterIndex={idx + 1}
        chapters={list.map((c, i) => ({ key: i, number: c.number ?? '', title: c.label }))}
        onSelectChapter={(i) => loadChapter(list[i], i)}
        onNextChapter={idx + 1 < list.length ? () => loadChapter(list[idx + 1], idx + 1) : undefined}
        onPrevChapter={idx > 0 ? () => loadChapter(list[idx - 1], idx - 1) : undefined}
        onClose={() => { setReader(null); setStep('chapters'); }}
        onPageChange={(pg, total) => saveMangaProgress(pg, total, reader.chapter)}
        onComplete={() => markComplete(reader.chapter?.number ?? chapters[chapterIndex]?.number ?? target)}
        attribution={null}
        initialPage={resumeRef.current.page}
        chapterLang={preferLang}
        onChapterLangChange={onLangChange ? switchLang : undefined}
      />
    );
  }

  const back = () => {
    if (step === 'media') { setMedia(null); setStep(chapters.length ? 'chapters' : 'works'); return; }
    if (step === 'chapters') { setStep('works'); return; }
    if (step === 'works') { setStep('search'); }
  };

  const unitWord = isManga ? t('smartSource.chapterWord') : t('smartSource.episodeWord');
  const targetLabel = target != null ? `${unitWord} ${target}` : '';
  const headerTitle = auto ? (title || t('smartSource.autoOpen')) : step === 'works' ? t('smartSource.chooseWork')
    : step === 'chapters' ? t('smartSource.chooseUnit', { unit: unitWord })
      : step === 'media' ? `${targetLabel ? `${targetLabel} • ` : ''}${title || ''}` : t('smartSource.smartOpen');

  const subtitle = autoLoading ? autoStatus : loading ? t('smartSource.preparingRequestedPartOnly')
    : step === 'works' ? t('smartSource.searchResults')
      : step === 'chapters' ? `${chapters.length} ${unitWord}`
        : step === 'media' ? `${targetLabel ? `${targetLabel} ${t('smartSource.pinnedSuffix')} • ` : ''}${shownMedia?.kind === 'pages' ? t('smartSource.myZordReader') : shownMedia?.kind === 'external' ? t('smartSource.originalPlayer') : shownMedia?.kind === 'focus' ? t('smartSource.playerWord') : t('smartSource.myZordPlayer')}`
          : t('smartSource.playerOrReaderOnly');

  const mediaTitle = target != null ? `${title || ''} • ${unitWord} ${target}` : (title || '');
  if (step === 'media' && !shownMedia) {
    return (
      <StageShell title={headerTitle} subtitle={subtitle} onClose={onClose} onBack={back}>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
          <TriangleAlert size={26} className="text-amber-400" />
          <p className="text-sm font-bold text-white">{t('smartSource.cannotOpenThisPart')}</p>
          <p className="text-[11px] leading-relaxed text-white/50">{t('smartSource.tryRetryOrAnotherEpisode')}</p>
          <button onClick={back} className="h-10 px-4 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-bold">
            {t('smartSource.back')}
          </button>
        </div>
      </StageShell>
    );
  }

  if (step === 'media' && shownMedia) {
    if (shownMedia.kind === 'pages') {
      return (
        <MangaReader pages={shownMedia.pages} genres={[]} chapterNumber={chapters[chapterIndex]?.number ?? ''}
          currentChapter={chapterIndex + 1} chapters={chapters.map((c, i) => ({ key: i, number: c.number ?? '', title: c.label }))}
          onSelectChapter={(i) => loadChapter(chapters[i], i)}
          onNextChapter={chapterIndex + 1 < chapters.length ? () => loadChapter(chapters[chapterIndex + 1], chapterIndex + 1) : undefined}
          onPrevChapter={chapterIndex > 0 ? () => loadChapter(chapters[chapterIndex - 1], chapterIndex - 1) : undefined}
          onClose={() => { setMedia(null); setStep('chapters'); }}
          onPageChange={(pg, total) => saveMangaProgress(pg, total, chapters[chapterIndex])}
          onComplete={() => markComplete(chapters[chapterIndex]?.number ?? target)}
          attribution={null}
          initialPage={resumeRef.current.page}
          chapterLang={preferLang}
          onChapterLangChange={onLangChange ? switchLang : undefined} />
      );
    }
    if (shownMedia.kind === 'embed') {
      return <SmartEmbed media={shownMedia} title={mediaTitle} onBack={back} onClose={onClose} />;
    }
    if (shownMedia.kind === 'focus') {
      return <SmartFocus media={shownMedia} title={mediaTitle} onBack={back} onClose={onClose} />;
    }
    if (shownMedia.kind === 'external') {
      return <SmartExternal media={shownMedia} title={mediaTitle} target={target}
        sourceName={activeSource?.name || shownMedia.source || ''}
        officialLinks={officialLinks}
        onRetry={auto ? () => resolveAuto() : null}
        onBack={back} onClose={onClose} />;
    }
    return <SmartVideo media={shownMedia} title={mediaTitle} onBack={back} onClose={onClose}
      workKey={String(malId || title || '')} episodeNumber={Number(target) || null}
      servers={shownMedia.servers || []}
      onPickServer={pickServer}
      serverBusyKey={serverBusyKey}
      serverError={serverError}
      onServerFailed={onServerFailed}
      onProgress={saveEpisodeProgress} onComplete={() => markComplete(target)}
      onPrevEpisode={() => goEpisode(targetNum - 1)} onNextEpisode={() => goEpisode(targetNum + 1)}
      hasPrev={hasPrevEpisode} hasNext={hasNextEpisode} episodeTotal={totalForNav}
      onOpenSource={shownMedia.pageUrl && shownMedia.pageUrl !== shownMedia.url ? () => {
        const pageUrl = shownMedia.pageUrl;
        setMedia(canFocus(pageUrl)
          ? { kind: 'focus', url: pageUrl, pageUrl, focusOffset: activeSource?.focusOffset || 0 }
          : { kind: 'external', url: pageUrl, pageUrl });
      } : null}
      onRetry={(at = 0) => {
        resumeRef.current = { ...resumeRef.current, time: Number(at) || 0 };
        if (chapters[chapterIndex]) loadChapter(chapters[chapterIndex], chapterIndex);
        else resolveAuto();
      }}
      initialTime={resumeRef.current.time}
      langButton={onLangChange ? (
        <button onClick={() => switchLang()} aria-label={preferLang === 'ar' ? t('smartSource.switchToEnglish') : t('smartSource.switchToArabic')}
          className="w-9 h-9 rounded-full bg-white/[0.07] flex items-center justify-center text-white/70 flex-shrink-0">
          <Languages size={16} />
        </button>
      ) : null} />;
  }

  const filtered = chapters.filter((c) => !chQuery || `${c.label} ${c.number ?? ''}`.toLowerCase().includes(chQuery.toLowerCase()));
  const visible = filtered.slice(0, chShown);

  return (
    <StageShell title={headerTitle} subtitle={subtitle} onClose={onClose} onBack={step === 'search' ? null : back}
      extra={<button onClick={() => setShowManual(v => !v)} aria-label={t('smartSource.pasteLink')} className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${showManual ? 'text-white' : 'bg-white/[0.07] text-white/70'}`} style={showManual ? { background: `${ACCENT}33` } : undefined}><Link2 size={16} /></button>}>
      {showManual && (
        <div className="px-3 py-2 border-b border-white/[0.07] bg-[#111114] flex gap-1.5">
          <input value={manual} onChange={(e) => setManual(e.target.value)} dir="ltr" placeholder={t('smartSource.pasteLinkPlaceholder')}
            className="flex-1 h-9 rounded-lg bg-white/[0.06] border border-white/10 px-3 text-[11px] text-white placeholder:text-white/25 outline-none focus:border-white/25" />
          <button onClick={loadManual} disabled={loading} className="h-9 px-3 rounded-lg text-[11px] font-black text-white disabled:opacity-40" style={{ background: ACCENT }}>{t('smartSource.extract')}</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto min-h-0 p-3">
        {(loading || autoLoading) && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-white/55">
            <Loader2 size={24} className="animate-spin" style={{ color: ACCENT }} />
            <p className="text-xs">{autoLoading ? autoStatus : t('smartSource.readingPageExtracting', { what: isManga ? t('smartSource.chapterPages') : t('smartSource.playerWord') })}</p>
            <p className="text-[10px] text-white/25">{t('smartSource.searchingBestVersion')}</p>
          </div>
        )}

        {!loading && !autoLoading && (error || autoError) && (
          <div className="max-w-sm mx-auto mt-10 rounded-2xl border border-white/10 bg-[#151518] p-5 text-center">
            <TriangleAlert size={24} className="mx-auto mb-2 text-amber-400" />
            <p className="text-sm font-bold text-white mb-1">{t('smartSource.cannotOpenThisPart')}</p>
            <p className="text-[11px] leading-relaxed text-white/50">{autoError || error}</p>
            <div className="flex flex-wrap justify-center gap-1.5 mt-4">
              <AutoRetry
                id={`smart-source:${kind}:${target}:${title}`}
                onRetry={() => (auto ? resolveAuto() : resolveSearch(activeSource))}
                reason={autoError || error || t('autoRetry.reasonSource')}
                maxAttempts={3}
                className="text-left"
              />
              <button onClick={() => setShowManual(true)} className="h-9 px-3 rounded-lg bg-white/10 text-white text-[11px] font-bold flex items-center gap-1"><Link2 size={13} /> {t('smartSource.pasteLink')}</button>
              {sourceSearchUrl ? (
                <a href={sourceSearchUrl} target="_blank" rel="noreferrer" className="h-9 px-3 rounded-lg bg-white/10 text-white text-[11px] font-bold flex items-center gap-1">
                  <ExternalLink size={13} /> {t('smartSource.openSourceSearch')}
                </a>
              ) : null}
            </div>
          </div>
        )}

        {!loading && !error && step === 'works' && (
          <div className="space-y-2">
            <p className="text-[10px] text-white/40 px-1 mb-1 flex items-center gap-1"><Sparkles size={11} /> {t('smartSource.chooseMatchingWork')}</p>
            {works.map((w) => (
              <button key={w.url} onClick={() => openWork(w)} className="w-full flex items-center gap-3 rounded-xl bg-white/[0.04] border border-white/[0.07] p-2.5 text-right active:scale-[0.99] transition-transform">
                {w.image ? <img decoding="async" src={w.image} alt="" className="w-11 h-14 rounded-lg object-cover bg-white/10 flex-shrink-0" /> : <div className="w-11 h-14 rounded-lg bg-white/[0.07] flex items-center justify-center flex-shrink-0"><BookOpen size={17} className="text-white/30" /></div>}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white line-clamp-2">{w.title}</p>
                </div>
                <ChevronLeft size={16} className="text-white/30 flex-shrink-0" />
              </button>
            ))}
          </div>
        )}

        {!loading && !error && step === 'chapters' && (
          <div>
            <div className="relative mb-2">
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30" />
              <input value={chQuery} onChange={(e) => { setChQuery(e.target.value); setChShown(120); }} placeholder={isManga ? t('smartSource.searchChapterPlaceholder') : t('smartSource.searchEpisodePlaceholder')}
                className="w-full h-10 rounded-xl bg-white/[0.05] border border-white/10 pr-9 pl-3 text-xs text-white placeholder:text-white/25 outline-none focus:border-white/25" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {visible.map((c) => (
                <button key={c.url} onClick={() => loadChapter(c, chapters.indexOf(c))}
                  className={`h-10 rounded-lg px-2 text-[11px] font-bold border text-right truncate ${chapters[chapterIndex]?.url === c.url ? 'border-white/30 text-white bg-white/10' : 'border-white/[0.07] bg-white/[0.035] text-white/70'}`}>
                  {c.label}
                </button>
              ))}
            </div>
            {filtered.length > visible.length && (
              <button onClick={() => setChShown(n => n + 150)} className="w-full h-10 mt-2 rounded-xl bg-white/[0.06] text-[11px] font-bold text-white/70">{t('smartSource.showMore', { n: filtered.length - visible.length })}</button>
            )}
            {moreUrl && (
              <button onClick={loadMoreChapters} disabled={loading} className="w-full h-10 mt-2 rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-bold text-white/65 disabled:opacity-40">
                {t('smartSource.loadMoreOf', { unit: isManga ? t('smartSource.chaptersWord') : t('smartSource.episodesWord') })}
              </button>
            )}
            {!filtered.length && <p className="text-center text-xs text-white/35 py-10">{t('smartSource.noMatchingChapter')}</p>}
          </div>
        )}

        {!loading && !autoLoading && !error && !autoError && !auto && step === 'search' && (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ background: `${ACCENT}22` }}>
              <Film size={24} style={{ color: ACCENT }} />
            </div>
            <p className="text-sm font-black text-white mb-1">{t('smartSource.smartOpenTitle', { title: title || t('smartSource.workWord') })}</p>
            <p className="text-[11px] leading-relaxed text-white/45">{t('smartSource.searchDescription')}</p>
            <button onClick={() => resolveSearch()} className="mt-4 h-10 px-5 rounded-xl text-xs font-black text-white" style={{ background: ACCENT }}>{t('smartSource.start')}</button>
          </div>
        )}
      </div>
    </StageShell>
  );
}
