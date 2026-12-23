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
  Captions, CheckCircle2, ChevronLeft, ChevronRight, Film, Gauge, Languages, Link2,
  List, Loader2, Lock, Maximize, Maximize2, Minimize, Pause, PictureInPicture2, Play,
  RectangleHorizontal, RotateCcw, RotateCw, Search, Settings, SkipForward, SlidersHorizontal, Sparkles,
  Sun, TriangleAlert, Unlock, Volume2, X, BookOpen, ExternalLink,
} from 'lucide-react';
import { findChapters, findAllChaptersUrl, findNextPage, findSearchFormUrl, findSiteEntry, findWorkLinks, extractMedia, mediaError, smartPage, canFocusUrl, relayProxyUrl } from '../lib/smartSource';
import { isBlocked } from '../lib/contentFilter';
import { resolveAutoSource } from '../lib/autoSource';
import { resolveAnime4upStream, resolveAnime4upServer, extractVnxStream } from '../lib/anime4up';
import { saveContinue, ensureContinue, getContinueFor } from '../lib/continueStore';
import { captureEpisodeFrame } from '../lib/episodeThumbs';
import MangaReader from './MangaReader';
import EpisodeList from './work/EpisodeList';
import SpatialSignOverlay from './player/SpatialSignOverlay';
import { parseAssSpatial, activeSpatialSigns } from '../lib/assSpatial';
import { translateShortTexts, translateSubtitleTexts, clearShortTextCache } from '../lib/signTranslate';
import { buildSubtitlePack, packStatusText, packAvailability, detectHardcodedSubtitle } from '../lib/subtitlePack';
import { recordEpisodePack } from '../lib/episodePackStore';
import { ocrJapaneseFrame } from '../lib/frameOcr';
import AutoRetry from './AutoRetry';
import ErrorDetails from './diagnostics/ErrorDetails';
import { reportError } from '../lib/errorMonitor';
import { openMiniScreen } from '../lib/miniScreen';
import { logPlaybackFailure } from '../lib/playbackLog';
import { getPref, setPref } from '../lib/prefs';
import { parseSubtitles, activeCues } from '../lib/media/subtitleCues';
import { useLivePlayerPrefs } from '../hooks/useLivePlayerPrefs';
import { getInstantSource, rememberInstantSource } from '../lib/media/instantCache';

const ACCENT = '#DC143C';
const PLAYER_PURPLE = '#8b5cf6';
const PLAYER_PROGRESS = 'linear-gradient(90deg, #8b5cf6, #a78bfa)';
const SUB_SIZE_PX = { sm: 17, md: 23, lg: 30, xl: 37 };
const SUB_FONTS = {
  tajawal: "Tajawal, Cairo, 'Noto Sans Arabic', sans-serif",
  cairo: "Cairo, 'Noto Sans Arabic', sans-serif",
  kufi: "'Noto Kufi Arabic', Cairo, sans-serif",
  naskh: "'Noto Naskh Arabic', 'Noto Sans Arabic', serif",
  system: "system-ui, -apple-system, 'Segoe UI', sans-serif",
};

function StageShell({ children, title, subtitle, onClose, onBack, extra, onMini, locked = false, overlay = false, chromeHidden = false, forceLtr = false, headerInset = false, embedded = false, theater = false, onEscape = null }) {
  const { t, dir } = useLang();
  const rootRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;
  const [titleOpen, setTitleOpen] = useState(false);

  useEffect(() => {
    const collapse = () => setTitleOpen(false);
    window.addEventListener('zord-player-title-collapse', collapse);
    return () => window.removeEventListener('zord-player-title-collapse', collapse);
  }, []);

  useEffect(() => {
    if (embedded) return undefined;
    const root = rootRef.current;
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
    const focusables = () => Array.from(root?.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') || [])
      .filter((el) => el.offsetParent !== null);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (escapeRef.current) { escapeRef.current(); return; }
        if (lockedRef.current) return;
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
  }, [embedded]);

    const shell = (
    <div ref={rootRef} role={embedded ? 'region' : 'dialog'} aria-modal={embedded ? undefined : 'true'} tabIndex={-1}
      data-zord-overlay={embedded ? undefined : true} data-zord-player-locked={locked ? 'true' : undefined}
      className={embedded
        ? (theater
          ? 'fixed inset-0 z-[175] flex h-dvh w-screen flex-col overflow-hidden bg-black outline-none'
          : 'relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-black outline-none')
        : `fixed inset-0 z-[175] flex flex-col bg-black outline-none ${overlay ? 'overflow-hidden' : ''}`} dir={forceLtr ? 'ltr' : dir}>
      <div
        className={overlay
          ? `absolute inset-x-0 top-0 z-50 flex items-center gap-2 px-3 py-2.5 bg-gradient-to-b from-black/95 via-black/70 to-transparent transition-opacity duration-300 ${chromeHidden ? 'pointer-events-none opacity-0' : 'opacity-100'} ${headerInset === 'episodes' ? 'sm:pr-[390px]' : headerInset === 'settings' ? 'sm:pr-[360px]' : ''}`
          : `flex items-center gap-2 px-3 py-2.5 bg-[#0d0d0f]/95 border-b border-white/[0.07] flex-shrink-0 ${headerInset === 'episodes' ? 'sm:pr-[390px]' : headerInset === 'settings' ? 'sm:pr-[360px]' : ''}`}
        style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}>
        {!embedded && (onBack ? (
          <button onClick={onBack} aria-label={t('smartSource.back')} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-95 hover:bg-white/15">
            {(forceLtr ? false : dir === 'rtl') ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          </button>
        ) : (
          <button onClick={onClose} aria-label={t('smartSource.close')}
            className="flex h-10 flex-shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#8b5cf6]/60 bg-[#8b5cf6]/20 px-2.5 text-[#ddd6fe] shadow-[0_0_22px_-8px_rgba(139,92,246,.9)] backdrop-blur-md transition-colors hover:bg-[#8b5cf6]/35 hover:text-white active:scale-95">
            <X size={17} />
            <span className="hidden text-[10px] font-black sm:inline">{dir === 'rtl' ? 'خروج' : 'Exit'}</span>
          </button>
        ))}
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => setTitleOpen((open) => !open)} className="block max-w-full text-start" aria-expanded={titleOpen}>
            <p className={`font-black text-white ${titleOpen ? 'whitespace-normal break-words' : 'truncate'} ${overlay ? 'text-[15px] sm:text-lg' : 'text-sm'}`}>{title}</p>
          </button>
          <p className={`truncate font-bold text-white/45 ${overlay ? 'text-[10.5px] sm:text-xs' : 'text-[10px]'}`}>{subtitle}</p>
        </div>
        {!embedded && onMini ? (
          <button type="button" onClick={onMini} aria-label={t('miniScreen.open')} title={t('miniScreen.open')}
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-95 hover:bg-white/15">
            <Maximize2 size={16} />
          </button>
        ) : null}
        {!embedded && extra}
        {!embedded && !locked && onBack && onClose && (
          <button onClick={onClose} aria-label={t('smartSource.close')}
            className="flex h-10 flex-shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#8b5cf6]/60 bg-[#8b5cf6]/20 px-2.5 text-[#ddd6fe] shadow-[0_0_22px_-8px_rgba(139,92,246,.9)] backdrop-blur-md transition-colors hover:bg-[#8b5cf6]/35 hover:text-white active:scale-95">
            <X size={17} />
            <span className="hidden text-[10px] font-black sm:inline">{dir === 'rtl' ? 'خروج' : 'Exit'}</span>
          </button>
        )}
      </div>
      {children}
    </div>
  );
  if (embedded) return shell;
  return typeof document !== 'undefined' ? createPortal(shell, document.body) : shell;
}

function formatClock(value) {
  const total = Math.max(0, Math.floor(Number(value) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function SeekBadge({ forward, seconds }) {
  return (
    <span className="relative flex h-6 w-6 items-center justify-center">
      {forward ? <RotateCw size={21} /> : <RotateCcw size={21} />}
      <span className="absolute text-[7px] font-black tabular-nums">{seconds}</span>
    </span>
  );
}

function SettingsSection({ icon: Icon, label, children }) {
  return (
    <section className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
      <p className="mb-2 flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-[0.16em] text-white/35">
        <Icon size={12} /> {label}
      </p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </section>
  );
}

function SettingsChip({ active = false, className = '', children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`h-8 rounded-full px-3 text-[10.5px] font-black transition-colors ${active ? 'text-white' : 'bg-white/[0.055] text-white/55 hover:bg-white/10 hover:text-white'} ${className}`}
      style={active ? { background: PLAYER_PURPLE } : undefined}
    >
      {children}
    </button>
  );
}

function SettingsToggle({ checked, onChange, label }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} role="switch" aria-checked={checked}
      className="flex w-full items-center justify-between gap-3 rounded-xl px-1 py-2 text-start">
      <span className="text-[12px] font-bold text-white/75">{label}</span>
      <span className={`relative h-6 w-11 flex-shrink-0 rounded-full transition-colors ${checked ? 'bg-[#8b5cf6]' : 'bg-white/15'}`}>
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}

const PLAYER_PANEL_KEY = 'zord_player_settings_panel';
function readPlayerPanel() {
  try {
    const saved = JSON.parse(localStorage.getItem(PLAYER_PANEL_KEY) || '{}');
    return {
      open: saved.open === true && typeof window !== 'undefined' && window.matchMedia?.('(min-width: 640px)').matches,
      tab: ['play', 'subs', 'display', 'shortcuts'].includes(saved.tab) ? saved.tab : 'play',
    };
  } catch { return { open: false, tab: 'play' }; }
}

function SmartVideo({ media, onClose, onBack, title, onProgress, onComplete, embedded = false, initialTime = 0, episodeLabel = '', onOpenSource = null, onRetry = null, servers = [], onPickServer = null, serverBusyKey = '', serverError = '', onServerFailed = null, workKey = '', malId = '', episodeNumber = null, onPrevEpisode = null, onNextEpisode = null, hasPrev = false, hasNext = false, episodeMeta = null, onSelectEpisode = null }) {
  const { t, dir, lang } = useLang();
  const ref = useRef(null);
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState('');
  const reportedErrorRef = useRef('');
  useEffect(() => {
    if (!error || reportedErrorRef.current === error) return;
    reportedErrorRef.current = error;
    reportError({
      details: errorDetails || error,
      source: 'SmartVideo',
      notify: false,
      severity: 'warning',
      context: { workId: workKey, malId, episode: episodeNumber, mediaType: media?.type },
    }).catch(() => {});
  }, [error, errorDetails, workKey, malId, episodeNumber, media?.type]);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [trackList, setTrackList] = useState([]);
  const [levels, setLevels] = useState([]);
  const savedQualityRef = useRef(getPref('quality', 'auto'));
  const [quality, setQuality] = useState(-1);
  const [now, setNow] = useState(initialTime || 0);
  const [total, setTotal] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(() => Math.max(0, Math.min(2, Number(getPref('volume', 1)) || 1)));
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(() => Math.max(0.25, Math.min(4, Number(getPref('speed', 1)) || 1)));
  const [hud, setHud] = useState(true);
  const [hudTick, setHudTick] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [seekFx, setSeekFx] = useState(null);
  const [endCard, setEndCard] = useState(null); // { next: boolean }
  const [endCountdown, setEndCountdown] = useState(10);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [initialPanel] = useState(readPlayerPanel);
  const [panel, setPanel] = useState(() => (initialPanel.open ? 'settings' : null));
  const [settingsTab, setSettingsTab] = useState(initialPanel.tab);
  useEffect(() => {
    try {
      localStorage.setItem(PLAYER_PANEL_KEY, JSON.stringify({ open: panel === 'settings', tab: settingsTab }));
    } catch { /* storage full */ }
  }, [panel, settingsTab]);
  const [captionIdx, setCaptionIdx] = useState(-1);
  const captionIdxRef = useRef(-1);
  const [locked, setLocked] = useState(false);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [brightness, setBrightness] = useState(() => Math.max(0.1, Math.min(2, Number(getPref('brightness', 1)) || 1)));
  const [buffering, setBuffering] = useState(false);
  const [assSigns, setAssSigns] = useState([]);
  const [signTranslations, setSignTranslations] = useState(() => new Map());
  const [ocrSigns, setOcrSigns] = useState([]);
  const [scanState, setScanState] = useState('idle');
  const [scanProgress, setScanProgress] = useState(0);
  const [videoFrame, setVideoFrame] = useState({ left: 0, top: 0, width: 100, height: 100 });
  const [signsEnabled, setSignsEnabled] = useState(() => getPref('signs', true) !== false);
  const [signPlacement, setSignPlacement] = useState(() => (getPref('signPlacement', 'side') === 'overlay' ? 'overlay' : 'side'));
  const [gestureHud, setGestureHud] = useState(null);
  const [holdSpeed, setHoldSpeed] = useState(false);
  const [skipTimes, setSkipTimes] = useState({ op: null, ed: null, source: null });
  const [osd, setOsd] = useState(null);
  const [subtitlePref, setSubtitlePref] = useState(() => {
    const saved = getPref('subLang', 'ar');
    return ['ar', 'en', 'ja', 'none'].includes(saved) ? saved : 'ar';
  });
  const [subDelay, setSubDelay] = useState(() => Number(getPref('subDelay', 0)) || 0);
  const [dualSubs, setDualSubs] = useState(() => getPref('dualSubs', false) === true);
  const [subtitlePack, setSubtitlePack] = useState(null);
  const subtitlePackRef = useRef(null);
  const [packPreparing, setPackPreparing] = useState(false);
  const [packProgress, setPackProgress] = useState(0);
  const [subSize, setSubSize] = useState(() => {
    const saved = getPref('subSize', 'md');
    return ['sm', 'md', 'lg', 'xl'].includes(saved) ? saved : 'md';
  });
  const [subStyle, setSubStyle] = useState(() => {
    const saved = getPref('subStyle', 'broadcast');
    return ['broadcast', 'official', 'outline', 'box', 'clean'].includes(saved) ? saved : 'broadcast';
  });
  const [subFont, setSubFont] = useState(() => {
    const saved = getPref('subFont', 'tajawal');
    return SUB_FONTS[saved] ? saved : 'tajawal';
  });
  const [subColor, setSubColor] = useState(() => getPref('subColor', '#ffffff') || '#ffffff');
  const [subBg, setSubBg] = useState(() => {
    const legacy = getPref('subBg', '__unset__');
    const saved = getPref('subBgOpacity', '__unset__');
    if (saved !== '__unset__') {
      const n = Number(saved);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
    }
    return legacy === '__unset__' || legacy === 'false' || legacy === false ? 0 : 0.75;
  });
  const [aspect, setAspect] = useState(() => {
    const saved = getPref('aspect', 'fit');
    return ['fit', 'fill', 'zoom'].includes(saved) ? saved : 'fit';
  });
  const [ambient, setAmbient] = useState(() => getPref('ambient', false) === true);
  const [theater, setTheater] = useState(() => getPref('theater', false) === true);
  const [autoScreenTranslate, setAutoScreenTranslate] = useState(() => getPref('autoScreenTranslate', false) === true);
  const [autoSkip, setAutoSkip] = useState(() => getPref('autoskip', true) !== false);
  const [autoNext, setAutoNext] = useState(() => getPref('autoplay', true) !== false);
  const osdTimer = useRef(null);
  const holdTimer = useRef(null);
  const opSkippedRef = useRef(false);
  const edSkippedRef = useRef(false);
  const playerRef = useRef(null);
  const seekFxTimer = useRef(null);
  const gestureRef = useRef(null);
  const gestureHudTimer = useRef(null);
  const frameCacheRef = useRef(new Map());
  const lastTapRef = useRef({ t: 0, side: null });
  const lastMouseRef = useRef(0);
  const clickTimerRef = useRef(null);
  const lastBumpRef = useRef(0);
  const hlsRef = useRef(null);
  const audioCtxRef = useRef(null);
  const gainRef = useRef(null);
  const boostedRef = useRef(false);
  const applyVolumeRef = useRef(null);
  const applyBrightnessRef = useRef(null);
  const scanFrameRef = useRef(null);
  const scanStateRef = useRef('idle');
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
  subtitlePackRef.current = subtitlePack;
  onServerFailedRef.current = onServerFailed;
  onRetryRef.current = onRetry;

  useEffect(() => { autoRecoverRef.current = 0; }, [workKey, episodeNumber]);

  useEffect(() => {
    opSkippedRef.current = false;
    edSkippedRef.current = false;
    setSkipTimes({ op: null, ed: null, source: null });
    const numericId = String(malId || '').match(/^\d+$/)?.[0];
    if (!numericId || !episodeNumber) return undefined;
    let cancelled = false;
    fetch(`https://api.aniskip.com/v2/skip-times/${numericId}/${episodeNumber}?types[]=op&types[]=ed&episodeLength=0`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.found) return;
        const op = data.results?.find((item) => item.skipType === 'op')?.interval || null;
        const ed = data.results?.find((item) => item.skipType === 'ed')?.interval || null;
        if (op || ed) setSkipTimes({ op, ed, source: 'aniskip' });
      })
      .catch(() => { /* fallback timestamps stay available */ });
    return () => { cancelled = true; };
  }, [malId, episodeNumber]);

  useEffect(() => { setPref('autoskip', Boolean(autoSkip)); }, [autoSkip]);
  useEffect(() => { setPref('autoplay', Boolean(autoNext)); }, [autoNext]);
  useEffect(() => { setPref('theater', Boolean(theater)); }, [theater]);
  useEffect(() => { setPref('signs', Boolean(signsEnabled)); }, [signsEnabled]);
  useEffect(() => { setPref('signPlacement', signPlacement); }, [signPlacement]);
  useEffect(() => { setPref('subLang', subtitlePref); }, [subtitlePref]);
  useEffect(() => { setPref('dualSubs', Boolean(dualSubs)); }, [dualSubs]);
  useEffect(() => { setPref('subDelay', Number(subDelay) || 0); }, [subDelay]);
  useEffect(() => { setPref('subSize', subSize); }, [subSize]);
  useEffect(() => { setPref('subStyle', subStyle); }, [subStyle]);
  useEffect(() => { setPref('subFont', subFont); }, [subFont]);
  useEffect(() => { setPref('subColor', subColor); }, [subColor]);
  useEffect(() => { setPref('subBgOpacity', subBg); }, [subBg]);
  useEffect(() => { setPref('aspect', aspect); }, [aspect]);
  useEffect(() => { setPref('ambient', Boolean(ambient)); }, [ambient]);
  useEffect(() => { setPref('autoScreenTranslate', Boolean(autoScreenTranslate)); }, [autoScreenTranslate]);
  useEffect(() => { scanStateRef.current = scanState; }, [scanState]);
  useEffect(() => { setPref('speed', Number(speed) || 1); if (ref.current) ref.current.playbackRate = Number(speed) || 1; }, [speed]);
  useEffect(() => {
    const id = setTimeout(() => setPref('volume', Number(volume) || 0), 350);
    return () => clearTimeout(id);
  }, [volume]);
  useEffect(() => {
    const id = setTimeout(() => setPref('brightness', Number(brightness) || 1), 350);
    return () => clearTimeout(id);
  }, [brightness]);

  useLivePlayerPrefs({
    quality: (value) => {
      const next = value === 'auto' || value == null || value === '' ? -1 : Number(value);
      setQuality(Number.isFinite(next) ? next : -1);
    },
    speed: (value) => setSpeed(Math.max(0.25, Math.min(4, Number(value) || 1))),
    volume: (value) => {
      const next = Math.max(0, Math.min(2, Number(value) || 0));
      setVolume(next);
      applyVolumeRef.current?.(next);
    },
    brightness: (value) => {
      const next = Math.max(0.1, Math.min(2, Number(value) || 1));
      setBrightness(next);
      applyBrightnessRef.current?.(next);
    },
    autoskip: (value) => setAutoSkip(Boolean(value)),
    autoplay: (value) => setAutoNext(Boolean(value)),
    theater: (value) => setTheater(Boolean(value)),
    signs: (value) => setSignsEnabled(Boolean(value)),
    signPlacement: (value) => setSignPlacement(value === 'overlay' ? 'overlay' : 'side'),
    subLang: (value) => setSubtitlePref(['ar', 'en', 'ja', 'none'].includes(value) ? value : 'ar'),
    dualSubs: (value) => setDualSubs(Boolean(value)),
    subDelay: (value) => setSubDelay(Math.max(-5, Math.min(5, Number(value) || 0))),
    subSize: (value) => setSubSize(['sm', 'md', 'lg', 'xl'].includes(value) ? value : 'md'),
    subStyle: (value) => setSubStyle(['broadcast', 'official', 'outline', 'box', 'clean'].includes(value) ? value : 'broadcast'),
    subFont: (value) => setSubFont(SUB_FONTS[value] ? value : 'tajawal'),
    subColor: (value) => setSubColor(String(value || '#ffffff')),
    subBgOpacity: (value) => setSubBg(Math.max(0, Math.min(1, Number(value) || 0))),
    subBg: (value) => setSubBg(typeof value === 'boolean' ? (value ? 0.75 : 0) : Math.max(0, Math.min(1, Number(value) || 0))),
    aspect: (value) => setAspect(['fit', 'fill', 'zoom'].includes(value) ? value : 'fit'),
    ambient: (value) => setAmbient(Boolean(value)),
  });

  const screenLang = subtitlePref === 'ar' || subtitlePref === 'en'
    ? subtitlePref
    : (lang === 'en' ? 'en' : 'ar');

  useEffect(() => {
    let cancelled = false;
    if (!signsEnabled || !assSigns.length) { setSignTranslations(new Map()); return undefined; }
    translateShortTexts(assSigns.map(sign => sign.text), screenLang)
      .then((map) => { if (!cancelled) setSignTranslations(map); })
      .catch(() => { if (!cancelled) setSignTranslations(new Map()); });
    return () => { cancelled = true; };
  }, [assSigns, signsEnabled, screenLang]);

  useEffect(() => {
    frameCacheRef.current.clear();
    setAssSigns([]);
    setOcrSigns([]);
    scanStateRef.current = 'idle';
    setScanState('idle');
  }, [media?.url]);

  useEffect(() => {
    const onRepairPlayer = () => { setError(''); setErrorDetails(''); setLoading(true); setReloadKey((key) => key + 1); };
    const onRepairSubtitles = () => { clearShortTextCache(); frameCacheRef.current.clear(); setOcrSigns([]); scanStateRef.current = 'idle'; setScanState('idle'); };
    window.addEventListener('zord-repair-player', onRepairPlayer);
    window.addEventListener('zord-repair-subtitles', onRepairSubtitles);
    return () => {
      window.removeEventListener('zord-repair-player', onRepairPlayer);
      window.removeEventListener('zord-repair-subtitles', onRepairSubtitles);
    };
  }, []);

  useEffect(() => {
    if (!paused) { setOcrSigns([]); setScanState('idle'); }
  }, [paused]);

  useEffect(() => {
    if (!unlockOpen) return undefined;
    const timer = setTimeout(() => setUnlockOpen(false), 2600);
    return () => clearTimeout(timer);
  }, [unlockOpen]);

  // End card: a real finish (not the 92% watched threshold) gets a
  // 10-second next-episode prompt. Auto advances only when the viewer has the
  // existing Auto setting on; otherwise Play now / Cancel are explicit.
  useEffect(() => {
    if (!endCard?.next || !autoNext || !onNextEpisode) return undefined;
    if (endCountdown <= 0) { onNextEpisode(); setEndCard(null); return undefined; }
    const timer = setTimeout(() => setEndCountdown((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [endCard, endCountdown, autoNext, onNextEpisode]);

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
    setErrorDetails('');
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
    const mediaDebug = () => [
      `kind=${media.kind}`,
      `url=${media.url || '-'}`,
      media.pageUrl ? `page=${media.pageUrl}` : '',
      media.currentServerKey ? `server=${media.currentServerKey}` : '',
    ].filter(Boolean).join(' · ');
    const fail = (message, details = '') => {
      if (cancelled) return;
      setLoading(false);
      setError(message);
      setErrorDetails(details || mediaDebug());
      logPlaybackFailure({
        malId: workKey,
        episode: episodeNumber,
        source: media.currentServerKey || media.pageUrl || media.url,
        error: message,
        details: details || mediaDebug(),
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
    const onVideoError = () => {
      const e = el.error;
      fail(t('smartSource.cannotPlayLinkInApp'), [
        `video.error.code=${e?.code ?? 'unknown'}`,
        e?.message ? `video.error.message=${e.message}` : '',
        `readyState=${el.readyState}`,
        `networkState=${el.networkState}`,
        mediaDebug(),
      ].filter(Boolean).join(' · '));
    };
    const onPlay = () => { setPaused(false); markReady(); window.dispatchEvent(new Event('zord-player-title-collapse')); };
    const onPause = () => { setPaused(true); window.dispatchEvent(new Event('zord-player-title-collapse')); };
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
            const wanted = savedQualityRef.current;
            const saved = wanted === 'auto' ? null : parsed.find((level) => level.label === wanted || String(level.id) === String(wanted));
            const level = saved ? saved.id : -1;
            setQuality(level);
            if (level >= 0) hls.currentLevel = level;
            markReady();
            tryPlay();
          });
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (data?.fatal) {
              fail(t('smartSource.cannotPlayLinkInApp'), [
                `hls=${data?.type || 'fatal'}/${data?.details || 'error'}`,
                data?.response?.code ? `http=${data.response.code}` : '',
                data?.url ? `segment=${data.url}` : '',
                mediaDebug(),
              ].filter(Boolean).join(' · '));
            }
          });
        } else if (el.canPlayType('application/vnd.apple.mpegurl')) {
          el.src = media.url;
          tryPlay();
        } else {
          fail(t('smartSource.browserUnsupportedStream'));
        }
      }).catch((e) => fail(t('smartSource.cannotPlayLinkInApp'), `${e?.message || e} · ${mediaDebug()}`));
    } else {
      el.src = media.url;
      tryPlay();
    }

    // A dead CDN can leave <video> black forever with no error event. Surface
    // it instead of leaving the viewer on a silent player.
    const watchdog = setTimeout(() => {
      if (!ready && !cancelled) fail(t('smartSource.streamTimedOut'), `15s without metadata · readyState=${el.readyState} · ${mediaDebug()}`);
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

  // Source pages embed WebVTT/SRT/ASS tracks. Fetch them through the CORS
  // relay and render the cues ourselves: native <track> ignores subtitle sync,
  // custom fonts and most style presets, especially on mobile browsers.
  useEffect(() => {
    const raw = Array.isArray(media?.subtitleTracks) ? media.subtitleTracks : [];
    const hardcoded = detectHardcodedSubtitle(media || {});
    setSubtitlePack(null);
    setPackPreparing(false);
    setPackProgress(0);
    if (!raw.length) {
      setTrackList([]);
      setAssSigns([]);
      const emptyPack = {
        tracks: [],
        availability: packAvailability({ tracks: [], hardcoded, videoReady: true }),
        complete: false,
        hardcoded,
        generated: [],
        failed: false,
      };
      setSubtitlePack(emptyPack);
      recordEpisodePack(workKey, episodeNumber, emptyPack);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const out = [];
      const signs = [];
      for (const track of raw) {
        if (!track?.file) continue;
        let text = null;
        for (const url of [relayProxyUrl(track.file), track.file]) {
          try {
            const r = await fetch(url);
            if (r.ok) { text = await r.text(); break; }
          } catch { /* try the next route */ }
        }
        if (!text) continue;
        const isAss = /^\s*\[script info\]/i.test(text.replace(/^\uFEFF/, '')) || /\.(ass|ssa)(\?|$)/i.test(track.file);
        if (isAss) signs.push(...parseAssSpatial(text));
        const cues = parseSubtitles(text, track.file);
        if (!cues.length) continue;
        const declared = String(track.lang || track.srclang || '').toLowerCase();
        const code = declared.match(/^(ar|en|ja)/)?.[1] || (/[\u0600-\u06FF]/.test(text.slice(0, 4000)) ? 'ar' : 'en');
        out.push({ ...track, lang: code, cues });
      }
      if (cancelled) return;
      setTrackList(out);
      setAssSigns(signs);
      // Soft subtitles can be switched and synced. When the source ships only
      // one language, build the missing AR/EN track as AI from the same cues;
      // the episode’s video remains RAW with subtitles turned off.
      setPackPreparing(true);
      const pack = await buildSubtitlePack(out, {
        media: media || {},
        translate: translateSubtitleTexts,
        cacheKey: `${workKey}:${episodeNumber}:${media?.url || ''}`,
        onProgress: (done, total) => {
          if (!cancelled) setPackProgress(total ? done / total : 0);
        },
      }).catch(() => null);
      if (cancelled) return;
      setPackPreparing(false);
      if (pack) {
        setTrackList(pack.tracks || out);
        setSubtitlePack(pack);
        recordEpisodePack(workKey, episodeNumber, pack);
      }
    })();
    return () => { cancelled = true; };
  }, [media, workKey, episodeNumber]);

  useEffect(() => {
    if (!trackList.length) {
      captionIdxRef.current = -1;
      setCaptionIdx(-1);
      return;
    }
    let index = -1;
    if (subtitlePref !== 'none') {
      index = trackList.findIndex((track) => String(track.lang || '').toLowerCase().startsWith(subtitlePref));
      if (index < 0) index = 0;
    }
    captionIdxRef.current = index;
    setCaptionIdx(index);
  }, [trackList, subtitlePref]);

  useEffect(() => {
    const player = playerRef.current;
    const video = ref.current;
    if (!player || !video) return undefined;
    const update = () => {
      const rect = player.getBoundingClientRect();
      if (!rect.width || !rect.height || !video.videoWidth || !video.videoHeight) {
        setVideoFrame({ left: 0, top: 0, width: 100, height: 100 });
        return;
      }
      if (aspect !== 'fit') {
        setVideoFrame({ left: 0, top: 0, width: 100, height: 100 });
        return;
      }
      const videoRatio = video.videoWidth / video.videoHeight;
      const shellRatio = rect.width / rect.height;
      if (videoRatio > shellRatio) {
        const height = (shellRatio / videoRatio) * 100;
        setVideoFrame({ left: 0, top: (100 - height) / 2, width: 100, height });
      } else {
        const width = (videoRatio / shellRatio) * 100;
        setVideoFrame({ left: (100 - width) / 2, top: 0, width, height: 100 });
      }
    };
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(player);
    video.addEventListener('loadedmetadata', update);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      video.removeEventListener('loadedmetadata', update);
      window.removeEventListener('resize', update);
    };
  }, [aspect, media?.url]);


  const changeQuality = (id) => {
    if (hlsRef.current) hlsRef.current.currentLevel = id;
    setQuality(id);
    const label = id === -1 ? 'auto' : (levels.find((level) => level.id === id)?.label || 'auto');
    savedQualityRef.current = label;
    setPref('quality', label);
  };
  const qualityOptions = [{ id: -1, label: t('smartSource.qualityAuto') }, ...levels];

  const opStart = Math.max(0, Number(skipTimes.op?.startTime) || 0);
  const opEnd = Math.max(opStart + 1, Number(skipTimes.op?.endTime) || 85);
  const edStart = Math.max(0, Number(skipTimes.ed?.startTime) || Math.max(0, total - 90));
  const edEnd = Math.max(edStart + 1, Number(skipTimes.ed?.endTime) || Math.max(1, total - 2));
  // Without real timestamps the windows below are only a guess (first 85 s /
  // last 90 s). The guess may offer a manual button on a full-length episode,
  // but must never jump on its own: it would cut the opening scene or ending.
  const opKnown = !!skipTimes.op;
  const edKnown = !!skipTimes.ed;
  const inOpWindow = total > 0 && (opKnown || total > 300) && now >= opStart - 1 && now < opEnd - 1;
  const inEdWindow = total > 0 && (edKnown || total > 300) && now >= edStart - 1 && now < edEnd - 1;
  const skipTarget = inEdWindow
    ? { type: 'ed', start: edStart, end: edEnd, known: edKnown }
    : inOpWindow ? { type: 'op', start: opStart, end: opEnd, known: opKnown } : null;
  const postCreditsAt = edEnd;
  const hasPostCredits = total > 0 && total - postCreditsAt > 25 && now >= postCreditsAt - 1 && now < total - 2;

  const bumpHud = useCallback((force = false) => {
    const ts = Date.now();
    if (!force && ts - lastBumpRef.current < 110) return;
    lastBumpRef.current = ts;
    setHud(true);
    setHudTick((n) => n + 1);
  }, []);

  const applyCaption = useCallback((idx) => {
    captionIdxRef.current = idx;
    setCaptionIdx(idx);
    bumpHud(true);
  }, [bumpHud]);

  useEffect(() => {
    if (!hud || loading || error || panel) return undefined;
    const timer = setTimeout(() => setHud(false), paused ? 2000 : 2400);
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
    clearTimeout(holdTimer.current);
    clearTimeout(osdTimer.current);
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

  // Every seek (buttons, keyboard, double-tap) accumulates into one growing
  // indicator, so ten quick taps read as +100s instead of ten flickers.
  const seekBy = useCallback((delta) => {
    const el = ref.current;
    if (!el) return;
    seekTo(el.currentTime + delta);
    const side = delta > 0 ? 'right' : 'left';
    const at = Date.now();
    setSeekFx((prev) => {
      const same = prev && prev.side === side && at - prev.at < 900;
      return { side, total: same ? prev.total + delta : delta, at };
    });
    clearTimeout(seekFxTimer.current);
    seekFxTimer.current = setTimeout(() => setSeekFx(null), 1000);
  }, [seekTo]);

  const toggleMute = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
    bumpHud(true);
  }, [bumpHud]);

  /**
   * Browsers cap HTMLMediaElement.volume at 1. For the upper half of the
   * 0–200% range we route the element through a Web Audio gain node; when the
   * graph is unavailable (native HLS, CORS-restricted MP4) we fall back to
   * the browser’s natural 100% instead of producing silence.
   */
  const ensureAudioBoost = useCallback(() => {
    if (gainRef.current) return gainRef.current;
    const el = ref.current;
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window['webkitAudioContext']);
    if (!el || !Ctx) return null;
    let sameOrigin = true;
    try { sameOrigin = new URL(media?.url || '', window.location.href).origin === window.location.origin; } catch { /* keep default */ }
    // A cross-origin MP4 without CORS becomes silent when routed through
    // Web Audio. Keep its native 100% volume instead of breaking playback.
    if (media?.type !== 'hls' && !sameOrigin && !String(media?.url || '').startsWith('blob:')) return null;
    try {
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      source.connect(gain);
      gain.connect(ctx.destination);
      audioCtxRef.current = ctx;
      gainRef.current = gain;
      return gain;
    } catch {
      return null;
    }
  }, [media]);

  useEffect(() => () => {
    try { audioCtxRef.current?.close?.(); } catch { /* already closed */ }
    audioCtxRef.current = null;
    gainRef.current = null;
    boostedRef.current = false;
  }, []);

  const setElementVolume = useCallback((value) => {
    const el = ref.current;
    if (!el) return;
    const v = Math.max(0, Math.min(2, Number(value) || 0));
    const gain = v > 1 || boostedRef.current ? ensureAudioBoost() : null;
    if (gain) {
      boostedRef.current = true;
      gain.gain.value = v;
      el.volume = 1;
    } else {
      el.volume = Math.min(1, v);
    }
    el.muted = v === 0;
    audioCtxRef.current?.resume?.().catch?.(() => {});
    setVolume(v);
    setMuted(v === 0);
  }, [ensureAudioBoost]);

  const applyVolume = useCallback((value) => {
    if (!ref.current) return;
    setElementVolume(value);
    bumpHud(true);
  }, [bumpHud, setElementVolume]);
  applyVolumeRef.current = applyVolume;

  const flashOsd = useCallback((text, icon = 'play') => {
    setOsd({ text, icon });
    clearTimeout(osdTimer.current);
    osdTimer.current = setTimeout(() => setOsd(null), 1200);
  }, []);

  const applyBrightnessLevel = useCallback((value) => {
    // 10%–200%: below 100% dims the picture, above it genuinely brightens it.
    const next = Math.max(0.1, Math.min(2, Number(value) || 1));
    setBrightness(next);
    if (ref.current) ref.current.style.filter = `brightness(${next})`;
  }, []);
  applyBrightnessRef.current = applyBrightnessLevel;

  const triggerSkip = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (skipTarget) {
      seekTo(skipTarget.end);
      flashOsd(skipTarget.type === 'ed' ? 'SKIP ED' : 'SKIP OP', 'skip');
      if (skipTarget.type === 'ed') edSkippedRef.current = true;
      else opSkippedRef.current = true;
      return;
    }
    seekTo(Math.min(Math.max(0, (el.duration || 0) - 1), el.currentTime + 85));
    flashOsd('+85s', 'skip');
  }, [skipTarget, seekTo, flashOsd]);

  const toggleCaptions = useCallback(() => {
    if (!trackList.length) { flashOsd(lang === 'ar' ? 'لا توجد ترجمة' : 'No subtitles', 'captions'); return; }
    const next = captionIdx >= 0 ? -1 : 0;
    applyCaption(next);
    setSubtitlePref(next < 0 ? 'none' : (trackList[next]?.lang || 'ar'));
  }, [trackList, captionIdx, applyCaption, flashOsd, lang]);

  const setSubtitleLanguage = useCallback((code) => {
    setSubtitlePref(code);
    if (code === 'none') { applyCaption(-1); return; }
    if (!trackList.length) {
      flashOsd(lang === 'ar' ? 'لا توجد ترجمة لهذه الحلقة' : 'No subtitles for this episode', 'captions');
      return;
    }
    const index = trackList.findIndex((track) => String(track.lang || '').toLowerCase().startsWith(code));
    if (index >= 0) applyCaption(index);
    else {
      applyCaption(-1);
      flashOsd(lang === 'ar' ? 'هذه اللغة غير متاحة' : 'Language unavailable', 'captions');
    }
  }, [trackList, applyCaption, flashOsd, lang]);

  const adjustSubtitleDelay = useCallback((delta) => {
    setSubDelay((value) => {
      const next = Math.max(-5, Math.min(5, Number((value + delta).toFixed(1))));
      flashOsd(`${next > 0 ? '+' : ''}${next.toFixed(1)}s`, 'captions');
      return next;
    });
  }, [flashOsd]);

  const toggleTheater = useCallback(() => {
    setTheater((value) => !value);
    setPanel(null);
    bumpHud(true);
  }, [bumpHud]);

  const scanFrame = useCallback(async () => {
    if (!signsEnabled) { flashOsd(lang === 'ar' ? 'ترجمة الشاشة مغلقة' : 'SCREEN TEXT OFF', 'captions'); return; }
    const video = ref.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    if (scanStateRef.current === 'scanning') return;
    const key = `${media?.url || ''}|${screenLang}|${video.currentTime.toFixed(1)}`;
    const cached = frameCacheRef.current.get(key);
    if (cached) {
      setOcrSigns(cached);
      setScanState(cached.length ? 'ready' : 'empty');
      return;
    }
    const scale = Math.min(1, 960 / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) { setScanState('error'); return; }
    try {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    } catch {
      scanStateRef.current = 'cors';
      setScanState('cors');
      return;
    }
    scanStateRef.current = 'scanning';
    setScanState('scanning');
    setScanProgress(0);
    try {
      const lines = await ocrJapaneseFrame(canvas, (progress) => setScanProgress(progress));
      if (!lines.length) {
        frameCacheRef.current.set(key, []);
        setOcrSigns([]);
        scanStateRef.current = 'empty';
        setScanState('empty');
        return;
      }
      const translations = await translateShortTexts(lines.map(line => line.original), screenLang,
        (done, total) => setScanProgress(total ? done / total : 0));
      const next = lines.map((line, index) => ({
        ...line,
        id: `ocr-${index}-${Math.round(line.box.x)}-${Math.round(line.box.y)}`,
        text: translations.get(line.original) || line.original,
      }));
      frameCacheRef.current.set(key, next);
      setOcrSigns(next);
      scanStateRef.current = 'ready';
      setScanState('ready');
      if (document.pointerLockElement) document.exitPointerLock?.();
    } catch {
      scanStateRef.current = 'error';
      setScanState('error');
    }
  }, [flashOsd, lang, media?.url, screenLang, signsEnabled]);

  useEffect(() => { scanFrameRef.current = scanFrame; }, [scanFrame]);

  // Live OCR is opt-in. Four seconds keeps the overlay close to the frame
  // without turning every playback into a CPU-heavy tesseract run.
  useEffect(() => {
    if (!autoScreenTranslate || !signsEnabled || loading || error) return undefined;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return undefined;
    // "Instant" on-screen translation: scan often enough that signs change
    // with the scene, while the X shortcut/pause still forces a scan now.
    const timer = setInterval(() => { scanFrameRef.current?.(); }, 1500);
    return () => clearInterval(timer);
  }, [autoScreenTranslate, signsEnabled, loading, error, media?.url]);

  useEffect(() => {
    if (!paused || !signsEnabled || loading || error) return undefined;
    const id = setTimeout(() => scanFrameRef.current?.(), 120);
    return () => clearTimeout(id);
  }, [paused, signsEnabled, loading, error]);

  // Keyboard control inside the full-screen player.
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || document.activeElement?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (e.code === 'Space' || key === 'k') { e.preventDefault(); togglePlay(); flashOsd(paused ? 'PLAY' : 'PAUSE', 'play'); return; }
      if (key === 's') { e.preventDefault(); triggerSkip(); return; }
      if (key === 'n' && hasNext) { e.preventDefault(); onNextEpisode?.(); flashOsd('NEXT', 'skip'); return; }
      if (key === 'p' && hasPrev) { e.preventDefault(); onPrevEpisode?.(); flashOsd('PREV', 'skip'); return; }
      if (key === 't') { e.preventDefault(); toggleTheater(); flashOsd('THEATER', 'display'); return; }
      if (key === 'f') { e.preventDefault(); toggleFullscreen(); flashOsd('FULLSCREEN', 'display'); return; }
      if (key === 'm') { e.preventDefault(); toggleMute(); flashOsd(muted ? 'UNMUTE' : 'MUTE', 'volume'); return; }
      if (key === 'c') { e.preventDefault(); toggleCaptions(); return; }
      if (key === 'x') { e.preventDefault(); scanFrame(); return; }
      if (key === 'g') { e.preventDefault(); adjustSubtitleDelay(-0.5); return; }
      if (key === 'h') { e.preventDefault(); adjustSubtitleDelay(0.5); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); const step = e.shiftKey ? -30 : -5; seekBy(step); flashOsd(`${step}s`, 'skip'); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); const step = e.shiftKey ? 30 : 5; seekBy(step); flashOsd(`+${step}s`, 'skip'); return; }
      if (/^[0-9]$/.test(e.key) && total > 0) { e.preventDefault(); seekTo((Number(e.key) / 10) * total); flashOsd(`${Number(e.key) * 10}%`, 'skip'); return; }
      if (paused && (e.key === ',' || e.key === '.')) {
        e.preventDefault();
        seekBy(e.key === ',' ? -1 / 24 : 1 / 24);
        flashOsd(e.key === ',' ? '-1f' : '+1f', 'play');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasNext, hasPrev, onNextEpisode, onPrevEpisode, paused, total, muted, togglePlay, triggerSkip, toggleTheater, toggleMute, toggleCaptions, adjustSubtitleDelay, seekBy, seekTo, flashOsd, scanFrame, lang]);

  useEffect(() => {
    if (!autoSkip || !skipTarget?.known) return;
    if (skipTarget.type === 'op' && !opSkippedRef.current) {
      opSkippedRef.current = true;
      seekTo(skipTarget.end);
      flashOsd('AUTO SKIP OP', 'skip');
    } else if (skipTarget.type === 'ed' && !edSkippedRef.current) {
      edSkippedRef.current = true;
      seekTo(skipTarget.end);
      flashOsd('AUTO SKIP ED', 'skip');
    }
  }, [autoSkip, skipTarget, seekTo, flashOsd]);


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
    if (e.button != null && e.button !== 0 || locked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const side = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    gestureRef.current = {
      x: e.clientX, y: e.clientY, rect, side,
      mouse: e.pointerType === 'mouse',
      moved: false,
      startVolume: volume,
      startBrightness: brightness,
      started: Date.now(),
    };
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      const g = gestureRef.current;
      if (!g || g.moved) return;
      g.held = true;
      setHoldSpeed(true);
      if (ref.current) ref.current.playbackRate = 2;
      flashOsd('2x >>', 'play');
    }, 420);
  };

  const onSurfaceMove = (e) => {
    const g = gestureRef.current;
    if (!g) return;
    const dx = Math.abs(e.clientX - g.x);
    const dy = Math.abs(e.clientY - g.y);
    if (dx > 8 || dy > 8) { g.moved = true; clearTimeout(holdTimer.current); }
    if (dy < 12 || dx > dy * 1.25 || g.held) return;
    const ratio = (g.y - e.clientY) / Math.max(120, g.rect.height * 0.55);
    // The right edge controls volume; the left edge controls brightness.
    if (g.side === 'right') {
      const value = Math.max(0, Math.min(2, g.startVolume + ratio * 2));
      applyVolume(value);
      setGestureHud({ side: 'right', value: value / 2, label: Math.round(value * 100), icon: 'volume' });
    } else {
      const value = Math.max(0.1, Math.min(2, g.startBrightness + ratio * 1.9));
      applyBrightnessLevel(value);
      setGestureHud({ side: 'left', value: (value - 0.1) / 1.9, label: Math.round(value * 100), icon: 'brightness' });
    }
  };

  const onSurfaceUp = (e) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    clearTimeout(holdTimer.current);
    if (g?.held) {
      setHoldSpeed(false);
      if (ref.current) ref.current.playbackRate = speed;
      setGestureHud(null);
      return;
    }
    setGestureHud(null);
    if (!g || g.moved) return;
    if (Math.abs(e.clientX - g.x) > 20 || Math.abs(e.clientY - g.y) > 20) return;
    if (panel === 'episodes') { setPanel(null); bumpHud(true); return; }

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
      seekBy(g.side === 'left' ? -10 : 10);
      lastTapRef.current = { t: 0, side: null };
      return;
    }
    lastTapRef.current = { t: ts, side: g.side };
    if (hud && !paused) setHud(false);
    else bumpHud(true);
  };

  const onWheel = (e) => {
    if (Math.abs(e.deltaY) < 2) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const side = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    if (side === 'right') {
      const value = Math.max(0, Math.min(2, volume - Math.sign(e.deltaY) * 0.1));
      applyVolume(value);
      setGestureHud({ side: 'right', value: value / 2, label: Math.round(value * 100), icon: 'volume' });
    } else {
      const value = Math.max(0.1, Math.min(2, brightness - Math.sign(e.deltaY) * 0.08));
      applyBrightnessLevel(value);
      setGestureHud({ side: 'left', value: (value - 0.1) / 1.9, label: Math.round(value * 100), icon: 'brightness' });
    }
    clearTimeout(gestureHudTimer.current);
    gestureHudTimer.current = setTimeout(() => setGestureHud(null), 900);
    clearTimeout(osdTimer.current);
  };

  const cancelSurface = () => {
    clearTimeout(holdTimer.current);
    clearTimeout(gestureHudTimer.current);
    gestureRef.current = null;
    setGestureHud(null);
    setHoldSpeed(false);
    if (ref.current) ref.current.playbackRate = speed;
  };

  const copySign = useCallback(async (text) => {
    try {
      await navigator.clipboard.writeText(String(text || ''));
      flashOsd(lang === 'ar' ? 'تم النسخ' : 'COPIED', 'captions');
    } catch {
      flashOsd(lang === 'ar' ? 'تعذر النسخ' : 'COPY FAILED', 'captions');
    }
  }, [flashOsd, lang]);

  const visibleSigns = useMemo(() => {
    if (!signsEnabled) return [];
    const active = activeSpatialSigns(assSigns, now).map((sign) => ({
      ...sign,
      text: signTranslations.get(sign.text) || sign.text,
    }));
    return [...active, ...ocrSigns];
  }, [assSigns, now, ocrSigns, signTranslations, signsEnabled]);

  const scanLabel = scanState === 'scanning'
    ? (lang === 'ar' ? `جاري قراءة الشاشة ${Math.round(scanProgress * 100)}%` : `Reading screen ${Math.round(scanProgress * 100)}%`)
    : scanState === 'cors'
      ? (lang === 'ar' ? 'تعذر قراءة الإطار بسبب حماية المصدر' : 'Source CORS blocks frame capture')
      : scanState === 'empty'
        ? (lang === 'ar' ? 'لم يتم العثور على نص ياباني' : 'No Japanese text found')
        : scanState === 'error'
          ? (lang === 'ar' ? 'تعذرت ترجمة الشاشة' : 'Screen translation failed')
          : (lang === 'ar' ? 'ترجمة الشاشة' : 'Translate screen');

  const progress = total > 0 ? Math.max(0, Math.min(100, (now / total) * 100)) : 0;
  const canPip = typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);

  const chromeHidden = !loading && !error && !hud && !panel;
  const subtitleTrack = captionIdx >= 0 ? trackList[captionIdx] : null;
  const secondaryTrack = dualSubs
    ? trackList.find((track) => track !== subtitleTrack && ['ar', 'en'].includes(track.lang)) || null
    : null;
  const subtitleText = subtitlePref !== 'none' && subtitleTrack
    ? activeCues(subtitleTrack.cues || [], now, subDelay).map((cue) => cue.text).join('\n')
    : '';
  const secondaryText = subtitlePref !== 'none' && secondaryTrack
    ? activeCues(secondaryTrack.cues || [], now, subDelay).map((cue) => cue.text).join('\n')
    : '';
  // Hardcoded subtitles already live in the pixels. Do not draw a duplicate
  // soft caption over them; only a matching soft track changes the language.
  const hardcodedActive = !trackList.length && subtitlePack?.hardcoded?.lang
    && subtitlePref !== 'none' && subtitlePack.hardcoded.lang === subtitlePref;
  const subPlate = subStyle === 'broadcast'
    ? Math.max(subBg, 0.46)
    : subStyle === 'box' ? Math.max(subBg, 0.72)
      : subStyle === 'clean' ? Math.min(subBg, 0.35)
        : subStyle === 'outline' ? 0 : subBg;
  const subtitleStyle = {
    color: '#ffffff',
    background: subPlate > 0 ? `rgba(0,0,0,${subPlate})` : 'transparent',
    fontFamily: SUB_FONTS[subFont],
    fontSize: SUB_SIZE_PX[subSize] || 23,
    fontWeight: 800,
    lineHeight: 1.32,
    textAlign: 'center',
    maxWidth: 'min(94%, 1000px)',
    padding: subStyle === 'broadcast' ? '0.16em 0.62em' : subStyle === 'box' ? '0.14em 0.55em' : subStyle === 'outline' ? '0 0.1em' : '0.03em 0.22em',
    borderRadius: subStyle === 'broadcast' || subStyle === 'box' ? 9 : 2,
    // Pure white, no outline/stroke/shadow: the subtitle must never look
    // like it has a black border, whatever style the reader selected.
    textShadow: 'none',
    WebkitTextStroke: '0',
    whiteSpace: 'pre-line',
    textWrap: 'balance',
    overflowWrap: 'anywhere',
    textTransform: 'none',
  };
  const subtitleBottom = chromeHidden
    ? 'max(5.5vh, calc(env(safe-area-inset-bottom) + 16px))'
    : 'max(118px, calc(env(safe-area-inset-bottom) + 100px))';
  const workTitle = String(title || '').split(' • ')[0] || title;
  const headerTitle = episodeNumber != null
    ? `${t('videoPlayer.episodeNumber', { n: episodeNumber })} • ${workTitle}`
    : workTitle;
  const episodeSubtitle = episodeNumber != null
    ? (episodeLabel || t('smartSource.playerInAppSubtitle'))
    : t('smartSource.playerInAppSubtitle');
  const opPct = total > 0 ? Math.max(2, Math.min(98, (opStart / total) * 100)) : 10;
  const edPct = total > 0 ? Math.max(2, Math.min(98, (edStart / total) * 100)) : 90;

  return (
    <StageShell title={headerTitle} subtitle={episodeSubtitle} onClose={onClose} onBack={null} forceLtr embedded={embedded}
      theater={theater} locked={locked}
      onEscape={() => { if (panel) { setPanel(null); bumpHud(true); return; } if (locked) { setUnlockOpen(true); return; } onClose?.(); }}
      headerInset={panel === 'episodes' ? 'episodes' : panel === 'settings' ? 'settings' : false}
      extra={(
        <div className="flex flex-shrink-0 items-center gap-1">
          {canPip && (
            <button type="button" onClick={togglePip} aria-label={t('videoPlayer.pip')} title={t('videoPlayer.pip')}
              className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-95 ${pip ? 'bg-white/15' : ''}`}>
              <PictureInPicture2 size={19} />
            </button>
          )}
        </div>
      )} locked
      overlay chromeHidden={chromeHidden || locked}>
      <div className={`relative flex flex-1 items-center justify-center bg-black transition-[padding] duration-300 ${panel === 'settings' ? 'sm:pr-[360px]' : panel === 'episodes' ? 'sm:pr-[390px]' : ''}`}>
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
            <ErrorDetails details={errorDetails || error} context={{ source: 'SmartVideo', workId: workKey, malId, episode: episodeNumber }} compact className="mt-2" />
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
              data-sub-size={subSize}
              data-sub-style={subStyle}
              style={{ '--zord-sub-color': subColor, '--zord-sub-bg': subBg > 0 ? `rgba(0,0,0,${subBg})` : 'transparent' }}
              dir="ltr"
              className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-black ${theater ? 'sm:px-0' : ''}`}
              onPointerMove={() => bumpHud()}
              onWheel={onWheel}
            >
              {ambient && (
                <>
                  <div aria-hidden="true" className="pointer-events-none absolute -inset-10 z-0 scale-110 bg-[radial-gradient(circle_at_center,rgba(139,92,246,.55),rgba(220,20,60,.18)_45%,transparent_72%)] blur-3xl" />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] ring-1 ring-inset ring-violet-400/20 shadow-[inset_0_0_120px_rgba(139,92,246,.18)]" />
                </>
              )}
              {(media?.poster || media?.imageUrl) && (
                <img src={media.poster || media.imageUrl} alt="" aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-[1] h-full w-full scale-125 object-cover blur-2xl saturate-150 transition-opacity duration-500 ${ambient ? 'opacity-55' : 'opacity-15'}`} />
              )}
              <video
                ref={ref}
                controls={false}
                autoPlay
                playsInline
                preload="metadata"
                poster={media?.poster || media?.imageUrl || undefined}
                className={`relative h-full w-full bg-transparent ${aspect === 'fill' ? 'object-cover' : aspect === 'zoom' ? 'scale-[1.08] object-cover' : 'object-contain'}`}
                style={{ filter: `brightness(${brightness})` }}
                onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
                onDurationChange={(e) => setTotal(Number(e.currentTarget.duration) || 0)}
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  setTotal(Number(el.duration) || 0);
                  setElementVolume(volume);
                  el.style.filter = `brightness(${brightness})`;
                }}
                onProgress={(e) => {
                  const el = e.currentTarget;
                  const ranges = el.buffered;
                  if (ranges?.length && el.duration) setBuffered((ranges.end(ranges.length - 1) / el.duration) * 100);
                }}
                onVolumeChange={(e) => {
                  if (!boostedRef.current) setVolume(e.currentTarget.volume);
                  setMuted(e.currentTarget.muted);
                }}
                onPlay={() => {
                  setPaused(false); setBuffering(false); setHud(false);
                  audioCtxRef.current?.resume?.().catch?.(() => {});
                }}
                onPlaying={() => setBuffering(false)}
                onWaiting={() => setBuffering(true)}
                onStalled={() => setBuffering(true)}
                onSeeking={() => setBuffering(true)}
                onSeeked={() => setBuffering(false)}
                onCanPlay={() => setBuffering(false)}
                onPause={() => { setPaused(true); setHud(true); }}
                onEnded={() => { setPaused(true); setHud(true); setBuffering(false); }}
              >
              </video>

              {!!subtitleText && !hardcodedActive && (
                <div className="pointer-events-none absolute inset-x-0 z-[18] flex flex-col items-center gap-1 px-3 sm:px-12"
                  style={{ bottom: subtitleBottom }}>
                  <span dir="auto" style={subtitleStyle}>{subtitleText}</span>
                  {!!secondaryText && (
                    <span dir="auto" style={{ ...subtitleStyle, fontSize: Math.max(12, (SUB_SIZE_PX[subSize] || 23) * 0.72), opacity: 0.92 }}>
                      {secondaryText}
                    </span>
                  )}
                </div>
              )}

              {visibleSigns.length > 0 && (
                <SpatialSignOverlay
                  signs={visibleSigns}
                  frame={videoFrame}
                  placement={signPlacement}
                  lang={lang}
                  onCopy={copySign}
                  onDismiss={paused && ocrSigns.length ? () => { setOcrSigns([]); setScanState('idle'); } : null}
                />
              )}
              {scanState !== 'idle' && scanState !== 'ready' && (
                <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center px-4">
                  <span className="rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-[10px] font-bold text-white/80 backdrop-blur-md">
                    {scanLabel}
                  </span>
                </div>
              )}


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

              {gestureHud && (
                <div className={`pointer-events-none absolute top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1.5 ${gestureHud.side === 'left' ? 'left-3' : 'right-3'}`}>
                  <div className="flex h-24 w-7 items-end justify-center overflow-hidden rounded-full border border-white/15 bg-black/55 backdrop-blur-md">
                    <div className="w-full rounded-full bg-[#8b5cf6]" style={{ height: `${Math.round(gestureHud.value * 100)}%` }} />
                  </div>
                  <span className="text-[9px] font-black tabular-nums text-white">{gestureHud.label ?? Math.round(gestureHud.value * 100)}%</span>
                  {gestureHud.icon === 'brightness' ? <Sun size={13} className="text-[#c4b5fd]" /> : <Volume2 size={13} className="text-[#c4b5fd]" />}
                </div>
              )}
              {holdSpeed && (
                <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-[11px] font-black text-white backdrop-blur-md">
                  2x <span className="text-[#c4b5fd]">&gt;&gt;</span>
                </div>
              )}
              {osd && (
                <div className="pointer-events-none absolute right-4 top-16 z-40 flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-1.5 text-[10px] font-black text-white backdrop-blur-md">
                  {osd.icon === 'captions' ? <Captions size={13} style={{ color: PLAYER_PURPLE }} /> : osd.icon === 'volume' ? <Volume2 size={13} style={{ color: PLAYER_PURPLE }} /> : osd.icon === 'display' ? <RectangleHorizontal size={13} style={{ color: PLAYER_PURPLE }} /> : <SkipForward size={13} style={{ color: PLAYER_PURPLE }} />}
                  {osd.text}
                </div>
              )}
              {locked && (
                <div className="absolute inset-0 z-[70] flex items-center justify-center bg-transparent"
                  onClick={() => { setUnlockOpen(true); }}>
                  {unlockOpen && (
                    <button type="button"
                      onClick={(e) => { e.stopPropagation(); setLocked(false); setUnlockOpen(false); setHud(true); }}
                      className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white shadow-2xl backdrop-blur-md transition-colors hover:bg-white/15"
                      aria-label={t('videoPlayer.unlockScreen')}>
                      <Unlock size={21} />
                    </button>
                  )}
                </div>
              )}

              <AnimatePresence>
                {seekFx && (
                  <motion.div
                    key={`${seekFx.side}-${seekFx.total}`}
                    initial={{ opacity: 0, scale: 0.55, x: seekFx.side === 'left' ? -18 : 18 }}
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 1.18 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 25 }}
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
                {!loading && paused && !locked && hud && !panel && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, scale: 0.72 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.82 }}
                    transition={{ type: 'spring', stiffness: 440, damping: 26 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={togglePlay}
                    aria-label={t('smartSource.tapToPlay')}
                    className="absolute inset-0 z-[12] m-auto flex h-[72px] w-[72px] items-center justify-center text-[#8b5cf6] drop-shadow-[0_0_24px_rgba(139,92,246,.55)]"
                  >
                    <Play size={58} fill="currentColor" className="translate-x-1" />
                  </motion.button>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {hud && !loading && !locked && (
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
                      <div className="relative mb-1">
                        {total > 300 && (
                          <div className="relative mx-1 h-3 select-none text-[7.5px] font-black uppercase tracking-[0.12em] text-white/45 sm:text-[8.5px]" aria-hidden="true">
                            <span className="absolute -translate-x-1/2" style={{ left: `${opPct}%` }}>OP</span>
                            <span className="absolute left-1/2 -translate-x-1/2">{lang === 'ar' ? 'الحلقة' : 'EPISODE'}</span>
                            <span className="absolute -translate-x-1/2" style={{ left: `${edPct}%` }}>ED</span>
                          </div>
                        )}
                        {/* On a phone the clock sits above the bar: in the button row it
                            pushed the fullscreen button past the screen edge. */}
                        <div className="px-1 text-left text-[11px] font-bold tabular-nums text-white/80 sm:hidden" dir="ltr">
                          {formatClock(now)}<span className="mx-1 text-white/30">/</span>{formatClock(total)}
                        </div>
                        <div className="relative flex h-5 items-center">
                          <div className="relative h-[3px] w-full rounded-full bg-white/20">
                            <div className="absolute inset-y-0 left-0 rounded-full bg-white/25 transition-[width] duration-150" style={{ width: `${Math.max(progress, buffered)}%` }} />
                            <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-100" style={{ width: `${progress}%`, background: PLAYER_PROGRESS }} />
                            <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#c4b5fd] shadow-lg" style={{ left: `${progress}%`, boxShadow: '0 0 0 3px rgba(139,92,246,.35)' }} />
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
                      </div>

                      <div className="flex items-center gap-1 sm:gap-2">
                        <button type="button" onClick={togglePlay} aria-label={paused ? t('videoPlayer.play') : t('videoPlayer.pause')}
                          className="flex h-10 w-10 flex-shrink-0 items-center justify-center text-[#8b5cf6] transition-transform hover:opacity-80 active:scale-95 sm:h-12 sm:w-12">
                          {paused ? <Play size={34} fill="currentColor" className="translate-x-0.5" /> : <Pause size={34} fill="currentColor" />}
                        </button>
                        <button type="button" onClick={() => seekBy(-10)} aria-label={t('videoPlayer.seekBack10')}
                          className="flex h-9 w-9 flex-shrink-0 items-center justify-center text-[#8b5cf6] transition-transform hover:opacity-80 active:scale-95 sm:h-10 sm:w-10">
                          <SeekBadge forward={false} seconds={10} />
                        </button>
                        <button type="button" onClick={() => seekBy(10)} aria-label={t('videoPlayer.seekFwd10')}
                          className="flex h-9 w-9 flex-shrink-0 items-center justify-center text-[#8b5cf6] transition-transform hover:opacity-80 active:scale-95 sm:h-10 sm:w-10">
                          <SeekBadge forward seconds={10} />
                        </button>

                        <span className="ms-1 hidden flex-shrink-0 font-bold tabular-nums text-white/80 sm:inline sm:text-[13px]" dir="ltr">
                          {formatClock(now)}<span className="mx-1 text-white/30">/</span>{formatClock(total)}
                        </span>

                        <div className="flex-1" />

                        {signsEnabled && (
                          <button type="button" onClick={scanFrame}
                            title={scanLabel} aria-label={scanLabel}
                            className="flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg px-1.5 text-[#c4b5fd] transition-colors hover:bg-white/10 hover:text-white sm:px-2.5">
                            {scanState === 'scanning' ? <Loader2 size={19} className="animate-spin" /> : <Languages size={19} />}
                            <span className="hidden text-[11px] font-bold lg:inline">{scanLabel}</span>
                          </button>
                        )}

                        {hasPrev && (
                          <button type="button" onClick={() => { onPrevEpisode?.(); flashOsd('PREV', 'skip'); }}
                            title={t('videoPlayer.previous') || (lang === 'ar' ? 'الحلقة السابقة' : 'Previous episode')} aria-label={t('videoPlayer.previous') || (lang === 'ar' ? 'الحلقة السابقة' : 'Previous episode')}
                            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-[#8b5cf6] transition-colors hover:bg-white/10 hover:text-[#c4b5fd] active:scale-90">
                            <ChevronLeft size={23} strokeWidth={2.6} />
                          </button>
                        )}
                        {hasNext && (
                          <button type="button" onClick={() => { onNextEpisode?.(); flashOsd('NEXT', 'skip'); }}
                            title={t('videoPlayer.next') || (lang === 'ar' ? 'الحلقة التالية' : 'Next episode')} aria-label={t('videoPlayer.next') || (lang === 'ar' ? 'الحلقة التالية' : 'Next episode')}
                            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-[#8b5cf6] transition-colors hover:bg-white/10 hover:text-[#c4b5fd] active:scale-90">
                            <ChevronRight size={23} strokeWidth={2.6} />
                          </button>
                        )}
                        <button type="button" onClick={() => { setPanel(p => (p === 'episodes' ? null : 'episodes')); bumpHud(true); }}
                          title={t('videoPlayer.episodesList')} aria-label={t('videoPlayer.episodesList')}
                          className={`hidden h-9 flex-shrink-0 items-center gap-1.5 rounded-lg px-1.5 transition-colors hover:bg-white/10 sm:flex sm:px-2.5 ${panel === 'episodes' ? 'text-[#8b5cf6]' : 'text-white/85 hover:text-white'}`}>
                          <List size={20} />
                          <span className="hidden sm:inline text-[11px] font-bold">{t('videoPlayer.episodesList')}</span>
                        </button>
                        <button type="button" onClick={() => { setPanel(p => (p === 'settings' ? null : 'settings')); bumpHud(true); }}
                          title={t('videoPlayer.playerSettings')} aria-label={t('videoPlayer.playerSettings')}
                          className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-white/10 ${panel === 'settings' ? 'text-[#8b5cf6]' : 'text-white/85'}`}>
                          <Settings size={20} />
                        </button>
                        <button type="button" onClick={() => { setSettingsTab('play'); setPanel('settings'); bumpHud(true); }}
                          title={t('videoPlayer.quality')} aria-label={t('videoPlayer.quality')}
                          className="hidden h-9 flex-shrink-0 items-center justify-center rounded-lg px-1.5 text-[11px] font-black text-white/85 transition-colors hover:bg-white/10 hover:text-white sm:flex">
                          {quality === -1 ? t('smartSource.qualityAuto') : (levels.find((level) => level.id === quality)?.label || t('videoPlayer.quality'))}
                        </button>
                        <button type="button" onClick={() => { setLocked(true); setUnlockOpen(false); setPanel(null); setHud(false); }}
                          title={t('videoPlayer.lockScreen')} aria-label={t('videoPlayer.lockScreen')}
                          className="hidden h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white sm:flex">
                          <Lock size={20} />
                        </button>
                        <button type="button" onClick={() => { setAmbient(v => !v); bumpHud(true); }}
                          title={ambient ? (lang === 'ar' ? 'إيقاف الإضاءة المحيطة' : 'Ambient off') : (lang === 'ar' ? 'الإضاءة المحيطة' : 'Ambient mode')}
                          aria-label={lang === 'ar' ? 'الإضاءة المحيطة' : 'Ambient mode'}
                          className={`hidden h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-white/10 sm:flex ${ambient ? 'text-[#8b5cf6]' : 'text-white/85'}`}>
                          <Sparkles size={19} />
                        </button>
                        <button type="button" onClick={toggleTheater}
                          title={theater ? t('videoPlayer.exitTheater') : t('videoPlayer.theaterMode')} aria-label={t('videoPlayer.theaterMode')}
                          className={`hidden h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-white/10 sm:flex ${theater ? 'text-[#8b5cf6]' : 'text-white/85'}`}>
                          <RectangleHorizontal size={21} />
                        </button>
                        <button type="button" onClick={toggleFullscreen} aria-label={t('videoPlayer.fullscreen')} title={t('videoPlayer.fullscreen')}
                          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white">
                          {fullscreen ? <Minimize size={21} /> : <Maximize size={21} />}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>
              {!locked && skipTarget && (
                <button type="button" onClick={triggerSkip}
                  className="absolute bottom-[104px] right-3 z-30 flex h-10 items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-4 text-[11px] font-black tracking-wide text-white transition-[background-color,transform] hover:bg-black/80 active:scale-95 sm:bottom-[100px]">
                  <SkipForward size={19} /> SKIP {skipTarget.type.toUpperCase()}
                </button>
              )}
              {!locked && hasPostCredits && (
                <button type="button" onClick={() => seekTo(postCreditsAt)}
                  className="absolute bottom-[152px] right-3 z-30 flex h-9 items-center rounded-full border-0 bg-black/45 px-3 text-[10px] font-bold text-white/65 transition-opacity hover:text-white sm:bottom-[148px]">
                  POST-CREDITS
                </button>
              )}

              <AnimatePresence>
                {panel === 'settings' && (
                  <motion.div
                    initial={{ x: 36, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: 36, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                    className={embedded
                      ? 'absolute inset-y-0 end-0 z-[60] flex w-full flex-col border-s border-white/10 bg-[#09090b] text-white shadow-2xl sm:w-[360px]'
                      : 'absolute inset-x-0 bottom-0 z-[60] flex h-[88vh] flex-col border-t border-white/10 bg-[#09090b] text-white shadow-[0_-24px_80px_rgba(0,0,0,.65)] sm:inset-y-0 sm:end-0 sm:start-auto sm:h-full sm:w-[360px] sm:border-s sm:border-t-0'}
                    dir={dir}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-start gap-2 border-b border-white/[0.07] px-4 py-4 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-black text-white">{t('videoPlayer.playerSettings')}</p>
                        <p className="mt-0.5 text-[10px] text-white/35">{t('videoPlayer.settingsHint')}</p>
                      </div>
                      <button type="button" onClick={() => { setPanel(null); bumpHud(true); }} aria-label={t('videoPlayer.close') || 'Close'}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-white/55 active:scale-95">
                        <X size={15} />
                      </button>
                    </div>

                    <div className="flex gap-1 overflow-x-auto border-b border-white/[0.07] px-3 py-3 sm:px-4">
                      {[
                        ['play', lang === 'ar' ? 'التشغيل' : 'Playback'],
                        ['subs', lang === 'ar' ? 'الترجمة' : 'Subtitles'],
                        ['display', lang === 'ar' ? 'العرض' : 'Display'],
                        ['shortcuts', lang === 'ar' ? 'الاختصارات' : 'Shortcuts'],
                      ].map(([id, label]) => (
                        <button key={id} type="button" onClick={() => setSettingsTab(id)}
                          className={`h-8 flex-1 whitespace-nowrap rounded-full px-2 text-[10.5px] font-black transition-colors ${settingsTab === id ? 'text-white' : 'text-white/50 hover:bg-white/[0.06] hover:text-white'}`}
                          style={settingsTab === id ? { background: PLAYER_PURPLE } : undefined}>
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
                      {settingsTab === 'play' && (
                        <div className="space-y-3">
                          {servers.length > 1 && (
                            <SettingsSection icon={Link2} label={lang === 'ar' ? 'المصدر' : 'Source'}>
                              {servers.map((server, index) => {
                                const active = server.key === media.currentServerKey;
                                const busy = serverBusyKey === server.key;
                                return (
                                  <SettingsChip key={server.key || index} active={active} disabled={busy}
                                    onClick={() => onPickServer?.(server)}>
                                    {busy ? <Loader2 size={12} className="inline-block animate-spin" /> : (server.shortLabel || `${lang === 'ar' ? 'سيرفر' : 'Server'} ${index + 1}`)}
                                  </SettingsChip>
                                );
                              })}
                            </SettingsSection>
                          )}
                          <SettingsSection icon={SlidersHorizontal} label={t('videoPlayer.quality')}>
                            {qualityOptions.map((option) => (
                              <SettingsChip key={option.id} active={quality === option.id} onClick={() => changeQuality(option.id)}>
                                {option.label}
                              </SettingsChip>
                            ))}
                          </SettingsSection>
                          <SettingsSection icon={Gauge} label={t('videoPlayer.playbackSpeed')}>
                            {[1, 1.25, 1.5, 2].map((value) => (
                              <SettingsChip key={value} active={speed === value}
                                onClick={() => { if (ref.current) ref.current.playbackRate = value; setSpeed(value); bumpHud(true); }}>
                                {value}x
                              </SettingsChip>
                            ))}
                          </SettingsSection>
                          <SettingsSection icon={Volume2} label={lang === 'ar' ? 'الصوت (0% – 200%)' : 'Volume (0% – 200%)'}>
                            <div className="w-full">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold tabular-nums text-white/55" dir="ltr">{Math.round(volume * 100)}%</span>
                                <button type="button" onClick={() => applyVolume(1)} className="text-[10px] font-black text-[#c4b5fd]">
                                  {lang === 'ar' ? 'الصوت الطبيعي' : 'Natural 100%'}
                                </button>
                              </div>
                              <input type="range" min={0} max={2} step={0.01} value={volume}
                                onChange={(e) => applyVolume(Number(e.target.value))}
                                className="mt-1.5 h-1.5 w-full accent-[#8b5cf6]" dir="ltr" />
                            </div>
                          </SettingsSection>
                          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3 py-1">
                            <SettingsToggle checked={autoSkip} onChange={setAutoSkip}
                              label={lang === 'ar' ? 'تخطي الافتتاحية والنهاية تلقائيًا' : 'Auto-skip intro & outro'} />
                            <SettingsToggle checked={autoNext} onChange={setAutoNext}
                              label={lang === 'ar' ? 'تشغيل الحلقة التالية تلقائيًا' : 'Auto-play next episode'} />
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <SettingsChip onClick={() => setPanel('episodes')}>
                              <List size={12} className="me-1 inline" /> {t('videoPlayer.episodesList')}
                            </SettingsChip>
                            <SettingsChip onClick={() => { setLocked(true); setUnlockOpen(false); setPanel(null); setHud(false); }}>
                              <Lock size={12} className="me-1 inline" /> {t('videoPlayer.lockScreen')}
                            </SettingsChip>
                          </div>
                        </div>
                      )}

                      {settingsTab === 'subs' && (
                        <div className="space-y-3">
                          <SettingsSection icon={Languages} label={lang === 'ar' ? 'لغة الترجمة' : 'Subtitle language'}>
                            {[['ar', lang === 'ar' ? 'عربي' : 'Arabic'], ['en', lang === 'ar' ? 'إنجليزي' : 'English'], ['ja', lang === 'ar' ? 'ياباني' : 'Japanese'], ['none', lang === 'ar' ? 'بدون' : 'None']].map(([code, label]) => (
                              <SettingsChip key={code} active={subtitlePref === code} onClick={() => setSubtitleLanguage(code)}>
                                {label}
                                {trackList.some((track) => track.lang === code && track.ai) ? ' · AI' : ''}
                              </SettingsChip>
                            ))}
                          </SettingsSection>
                          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                            <p className="text-[9.5px] font-black uppercase tracking-[0.16em] text-white/30">
                              {lang === 'ar' ? 'حزمة الإصدار' : 'Release pack'}
                            </p>
                            <p className={`mt-1 text-[11px] font-bold tabular-nums ${subtitlePack?.complete ? 'text-emerald-300' : 'text-amber-300'}`} dir="ltr">
                              {packStatusText(subtitlePack, lang)}
                            </p>
                            {packPreparing && (
                              <p className="mt-1 text-[9.5px] font-bold text-white/40">
                                {lang === 'ar' ? 'جارٍ تجهيز الترجمة المفقودة بالذكاء الاصطناعي…' : 'Preparing the missing AI track…'} {Math.round(packProgress * 100)}%
                              </p>
                            )}
                            {!packPreparing && subtitlePack?.hardcoded?.lang && !trackList.length && (
                              <p className="mt-1 text-[9.5px] font-bold text-white/40">
                                {lang === 'ar' ? 'الترجمة محفورة في الحلقة ولا يمكن إخفاؤها.' : 'Subtitles are burned into this episode and cannot be hidden.'}
                              </p>
                            )}
                          </div>
                          <SettingsSection icon={Captions} label={lang === 'ar' ? 'مزامنة الترجمة' : 'Subtitle sync'}>
                            <div className="w-full">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold tabular-nums text-white/55" dir="ltr">{subDelay > 0 ? '+' : ''}{Number(subDelay).toFixed(1)}s</span>
                                <button type="button" onClick={() => setSubDelay(0)} className="text-[10px] font-black text-[#c4b5fd]">
                                  {lang === 'ar' ? 'إعادة الضبط' : 'Reset'}
                                </button>
                              </div>
                              <input type="range" min={-5} max={5} step={0.1} value={subDelay}
                                onChange={(e) => setSubDelay(Number(e.target.value))}
                                className="mt-1.5 h-1.5 w-full accent-[#8b5cf6]" dir="ltr" />
                            </div>
                          </SettingsSection>
                          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3 py-1">
                            <SettingsToggle checked={dualSubs} onChange={setDualSubs}
                              label={lang === 'ar' ? 'ترجمة مزدوجة (عربي + إنجليزي)' : 'Dual subtitles (AR + EN)'} />
                          </div>
                          <SettingsSection icon={Captions} label={lang === 'ar' ? 'حجم الخط' : 'Font size'}>
                            {[['sm', lang === 'ar' ? 'صغير' : 'Small'], ['md', lang === 'ar' ? 'متوسط' : 'Medium'], ['lg', lang === 'ar' ? 'كبير' : 'Large'], ['xl', lang === 'ar' ? 'كبير جداً' : 'Extra large']].map(([value, label]) => (
                              <SettingsChip key={value} active={subSize === value} onClick={() => setSubSize(value)}>
                                {label}
                              </SettingsChip>
                            ))}
                          </SettingsSection>
                          <SettingsSection icon={Captions} label={lang === 'ar' ? 'شكل الترجمة' : 'Subtitle style'}>
                            {[
                              ['broadcast', lang === 'ar' ? 'تلفزيوني' : 'Broadcast'],
                              ['official', lang === 'ar' ? 'رسمي' : 'Official'],
                              ['outline', lang === 'ar' ? 'محدد' : 'Outline'],
                              ['box', lang === 'ar' ? 'خلفية' : 'Boxed'],
                              ['clean', lang === 'ar' ? 'ناعم' : 'Soft'],
                            ].map(([value, label]) => (
                              <SettingsChip key={value} active={subStyle === value} onClick={() => {
                                setSubStyle(value);
                                if (value === 'broadcast') { setSubColor('#ffffff'); setSubBg(0.55); }
                                if (value === 'official') { setSubColor('#ffffff'); setSubBg(0); }
                                if (value === 'outline') setSubBg(0);
                                if (value === 'box') setSubBg(0.75);
                                if (value === 'clean') setSubBg(0.35);
                              }}>
                                {label}
                              </SettingsChip>
                            ))}
                          </SettingsSection>
                          <SettingsSection icon={Captions} label={lang === 'ar' ? 'خط الترجمة' : 'Subtitle font'}>
                            {[
                              ['tajawal', lang === 'ar' ? 'طجوال (واضح)' : 'Tajawal (clear)'],
                              ['cairo', 'Cairo'],
                              ['kufi', lang === 'ar' ? 'كوفي' : 'Kufi'],
                              ['naskh', lang === 'ar' ? 'نسخ' : 'Naskh'],
                              ['system', lang === 'ar' ? 'خط النظام' : 'System'],
                            ].map(([value, label]) => (
                              <SettingsChip key={value} active={subFont === value} onClick={() => setSubFont(value)}>
                                {label}
                              </SettingsChip>
                            ))}
                          </SettingsSection>

                            <SettingsSection icon={Languages} label={lang === 'ar' ? 'ترجمة نصوص الشاشة' : 'On-screen text'}>
                              <div className="w-full">
                                <SettingsToggle checked={signsEnabled} onChange={setSignsEnabled}
                                  label={lang === 'ar' ? 'ترجمة اللافتات وواجهات الحالة' : 'Signs & stats translation'} />
                                <SettingsToggle checked={autoScreenTranslate} onChange={setAutoScreenTranslate}
                                  label={lang === 'ar' ? 'ترجمة الشاشة تلقائيًا فور تغيّر المشهد' : 'Auto-translate as the scene changes'} />
                                <p className="mt-1 px-1 text-[10px] leading-relaxed text-white/35">
                                  {lang === 'ar'
                                    ? 'تظهر تلقائيًا مع ملفات ASS. زر الترجمة و X يقرآن الشاشة فورًا حتى أثناء التشغيل.'
                                    : 'ASS signs appear automatically. The scan button and X read the screen instantly, even while playing.'}
                                </p>
                                <p className="mt-2 px-1 text-[9.5px] font-black uppercase tracking-[0.14em] text-white/30">
                                  {lang === 'ar' ? 'موضع الترجمة الجانبية' : 'Side translation position'}
                                </p>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  <SettingsChip active={signPlacement === 'side'} onClick={() => setSignPlacement('side')}>
                                    {lang === 'ar' ? 'بجانب النص الأصلي' : 'Beside original'}
                                  </SettingsChip>
                                  <SettingsChip active={signPlacement === 'overlay'} onClick={() => setSignPlacement('overlay')}>
                                    {lang === 'ar' ? 'فوق النص' : 'Overlay'}
                                  </SettingsChip>
                                </div>
                              </div>
                            </SettingsSection>
                        </div>
                      )}

                      {settingsTab === 'display' && (
                        <div className="space-y-3">
                          <SettingsSection icon={RectangleHorizontal} label={lang === 'ar' ? 'أبعاد الشاشة' : 'Aspect ratio'}>
                            {[['fit', lang === 'ar' ? 'احتواء' : 'Fit'], ['fill', lang === 'ar' ? 'ملء الشاشة' : 'Fill'], ['zoom', lang === 'ar' ? 'تكبير' : 'Zoom']].map(([value, label]) => (
                              <SettingsChip key={value} active={aspect === value} onClick={() => setAspect(value)}>
                                {label}
                              </SettingsChip>
                            ))}
                          </SettingsSection>
                          <SettingsSection icon={Sun} label={lang === 'ar' ? 'الإضاءة (10% – 200%)' : 'Brightness (10% – 200%)'}>
                            <div className="w-full">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold tabular-nums text-white/55" dir="ltr">{Math.round(brightness * 100)}%</span>
                                <button type="button" onClick={() => applyBrightnessLevel(1)} className="text-[10px] font-black text-[#c4b5fd]">
                                  {lang === 'ar' ? 'الإضاءة الطبيعية' : 'Natural 100%'}
                                </button>
                              </div>
                              <input type="range" min={0.1} max={2} step={0.01} value={brightness}
                                onChange={(e) => applyBrightnessLevel(Number(e.target.value))}
                                className="mt-1.5 h-1.5 w-full accent-[#8b5cf6]" dir="ltr" />
                            </div>
                          </SettingsSection>
                          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3 py-1">
                            <SettingsToggle checked={theater} onChange={setTheater}
                              label={lang === 'ar' ? 'وضع السينما' : 'Theater mode'} />
                            <SettingsToggle checked={ambient} onChange={setAmbient}
                              label={lang === 'ar' ? 'الإضاءة المحيطية' : 'Ambient mode'} />
                          </div>
                        </div>
                      )}

                      {settingsTab === 'shortcuts' && (
                        <div className="space-y-2">
                          {[
                            ['Space / K', lang === 'ar' ? 'تشغيل / إيقاف مؤقت' : 'Play / pause'],
                            ['S', lang === 'ar' ? 'تخطي الافتتاحية / النهاية' : 'Skip OP / ED'],
                            ['N / P', lang === 'ar' ? 'الحلقة التالية / السابقة' : 'Next / previous episode'],
                            ['T / F', lang === 'ar' ? 'وضع السينما / ملء الشاشة' : 'Theater / fullscreen'],
                            ['M', lang === 'ar' ? 'كتم / إلغاء الكتم' : 'Mute / unmute'],
                            ['C', lang === 'ar' ? 'إظهار / إخفاء الترجمة' : 'Toggle subtitles'],
                              ['X', lang === 'ar' ? 'ترجمة الشاشة فورًا' : 'Scan screen now'],
                            ['G / H', lang === 'ar' ? 'تأخير الترجمة -/+ 0.5s' : 'Subtitle delay -/+ 0.5s'],
                            ['← / →', lang === 'ar' ? 'تقديم 5 ثوانٍ' : 'Seek 5 seconds'],
                            ['Shift + ← / →', lang === 'ar' ? 'تقديم 30 ثانية' : 'Seek 30 seconds'],
                            ['0 – 9', lang === 'ar' ? 'الانتقال إلى 0% – 90%' : 'Jump to 0% – 90%'],
                            [', / .', lang === 'ar' ? 'إطار للخلف / للأمام' : 'Frame back / forward'],
                            [lang === 'ar' ? 'عجلة الفأرة' : 'Mouse wheel', lang === 'ar' ? 'مستوى الصوت' : 'Volume'],
                          ].map(([key, label]) => (
                            <div key={key} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                              <span className="text-[11px] text-white/55">{label}</span>
                              <kbd className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 font-sans text-[10px] font-bold text-white/70">{key}</kbd>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>


              <AnimatePresence>
                {panel === 'episodes' && (
                  <motion.div
                    initial={{ x: 36, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: 36, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                    className={embedded
                      ? 'absolute inset-y-0 end-0 z-[60] flex w-full flex-col border-s border-white/10 bg-[#09090b] text-white shadow-2xl sm:w-[390px]'
                      : 'fixed inset-x-0 bottom-0 z-[60] flex max-h-[86vh] flex-col border-t border-white/10 bg-[#09090b] text-white shadow-[0_-24px_80px_rgba(0,0,0,.65)] sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[390px] sm:border-l sm:border-t-0'}
                    dir={dir}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="border-b border-white/[0.07] px-4 py-4">
                      <p className="text-base font-black text-white">{t('videoPlayer.episodesList')}</p>
                      <p className="mt-0.5 text-[10px] text-white/35">
                        {episodeMeta?.aired ? `${episodeMeta.aired} ${lang === 'ar' ? 'حلقة' : 'episodes'}` : (lang === 'ar' ? 'اختر حلقة للمتابعة' : 'Pick an episode')}
                      </p>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
                      {episodeMeta?.malId ? (
                        <EpisodeList
                          malId={String(episodeMeta.malId)}
                          workKey={String(episodeMeta.workKey || episodeMeta.malId)}
                          aired={episodeMeta.aired}
                          total={episodeMeta.total}
                          poster={episodeMeta.poster}
                          titles={episodeMeta.titles || {}}
                          labels={episodeMeta.labels || {}}
                          current={episodeMeta.current}
                          availability={episodeMeta.availability || null}
                          sidebar
                          onPlay={(n) => { onSelectEpisode?.(n); setPanel(null); }}
                          onOfficial={(url) => { if (url) window.open(url, '_blank', 'noopener,noreferrer'); }}
                        />
                      ) : (
                        <div className="space-y-1.5">
                          {(episodeMeta?.chapters || []).map((chapter, index) => {
                            const number = chapter.number ?? chapter.chapter ?? index + 1;
                            const active = Number(number) === Number(episodeNumber);
                            return (
                              <button key={`${number}-${index}`} type="button"
                                onClick={() => { onSelectEpisode?.(number); setPanel(null); }}
                                className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-start ${active ? 'border-[#8b5cf6]/55 bg-[#8b5cf6]/12 text-white' : 'border-white/[0.06] bg-white/[0.025] text-white/70 hover:bg-white/[0.06]'}`}>
                                <span className="w-9 flex-shrink-0 text-[11px] font-black tabular-nums text-[#c4b5fd]">#{number}</span>
                                <span className="min-w-0 flex-1 truncate text-[11.5px] font-bold">{chapter.label || chapter.title || (lang === 'ar' ? `الحلقة ${number}` : `Episode ${number}`)}</span>
                                {active && <span className="text-[9px] font-black text-[#c4b5fd]">{lang === 'ar' ? 'الآن' : 'NOW'}</span>}
                              </button>
                            );
                          })}
                        </div>
                      )}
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
                        {hasPostCredits && (
                          <button type="button"
                            onClick={() => { setEndCard(null); seekTo(postCreditsAt); ref.current?.play?.().catch(() => {}); }}
                            className="mt-2 text-[10px] font-bold text-[#c4b5fd] hover:text-white">
                            POST-CREDITS
                          </button>
                        )}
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
                <div className="pointer-events-none absolute inset-0 z-[30] flex flex-col items-center justify-center gap-4 bg-black/45 backdrop-blur-[3px]">
                  <div className="relative flex h-16 w-16 items-center justify-center">
                    <span className="absolute inset-0 rounded-full border border-white/10" />
                    <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent" style={{ borderTopColor: '#ffffff', borderRightColor: 'rgba(139,92,246,.72)', animationDuration: '1.15s' }} />
                    <span className="absolute inset-2 rounded-full bg-white/[0.035]" />
                    <span className="relative text-2xl font-black tracking-tight text-white/90">Z</span>
                  </div>
                  <p className="text-[11px] font-black tracking-[0.12em] text-white/70">{t('smartSource.startingPlayer')}</p>
                  <span className="relative h-[3px] w-48 overflow-hidden rounded-full bg-white/10">
                    <span className="absolute inset-y-0 w-1/2 animate-pulse rounded-full" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.9), transparent)' }} />
                  </span>
                </div>
              )}
                {buffering && !loading && !error && (
                  <div className="pointer-events-none absolute right-3 top-3 z-[31] flex items-center gap-2 rounded-full border border-white/10 bg-black/55 px-3 py-1.5 backdrop-blur-md">
                    <Loader2 size={13} className="animate-spin text-white/80" />
                    <p className="text-[10px] font-bold text-white/75">
                      {lang === 'ar' ? 'جارٍ التحميل…' : 'Buffering…'}
                    </p>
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

function SmartEmbed({ media, onClose, onBack, title, embedded = false }) {
  const { t } = useLang();
  useSourceNavigationGuard();
  return (
    <StageShell title={title} subtitle={t('smartSource.embedSubtitle')} onClose={onClose} onBack={null} embedded={embedded}
      onMini={() => { if (openMiniScreen({ url: media.url, title, subtitle: t('smartSource.embedSubtitle') })) onClose?.(); }}>
      <div className="flex-1 bg-black min-h-0">
        <PlayerFrame key={media.url} src={media.url} title={title} className="w-full h-full bg-black" />
      </div>
    </StageShell>
  );
}

function SmartExternal({ media, onClose, onBack, title, target, sourceName = '', officialLinks = [], onRetry = null, embedded = false }) {
  const { t } = useLang();
  const fallbackKind = media?.searchFallback ? 'search' : 'episode';
  const sourceLabel = sourceName || t('smartSource.sourceWord');
  const primaryLabel = fallbackKind === 'search'
    ? t('smartSource.openSourceSearchNamed', { source: sourceLabel })
    : t('smartSource.openEpisodeOnSource', { source: sourceLabel });
  const official = (Array.isArray(officialLinks) ? officialLinks : []).filter((link) => link?.url).slice(0, 3);
  const youtubeQuery = encodeURIComponent(`${title || ''} ${target != null ? `episode ${target}` : ''}`.trim());
  return (
    <StageShell title={title} subtitle={t('smartSource.cannotPlayInAppSubtitle')} onClose={onClose} onBack={null} embedded={embedded}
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

function SmartFocus({ media, onClose, onBack, title, embedded = false }) {
  const { t } = useLang();
  useSourceNavigationGuard();
  const [offset, setOffset] = useState(() => Math.max(0, Number(media?.focusOffset) || 0));
  const move = (d) => setOffset((v) => {
    const next = Math.max(0, Math.min(1400, v + d));
    setPref('focusOffset', next);
    return next;
  });
  return (
    <StageShell title={title} subtitle={t('smartSource.focusSubtitle')} onClose={onClose} onBack={null} embedded={embedded}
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

export default function SmartSource({ open, source, sources = [], auto = false, target, chapterUrl = '', chapters: initialChapters = [], kind = 'manga', title = '', titles = [], preferLang = 'ar', malId = '', imageUrl = '', episodeDuration = 0, episodeTotal = 0, episodeAired = 0, episodeTitlesMap = {}, episodeLabelsMap = {}, episodeAvailability = null, posterUrl = '', officialLinks = [], onEpisodeNavigate = null, onClose, onComplete, onLangChange, embedded = false }) {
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
  const sourceReportedRef = useRef('');
  useEffect(() => {
    if (!error || sourceReportedRef.current === error) return;
    sourceReportedRef.current = error;
    reportError({
      details: error,
      source: 'SmartSource',
      notify: false,
      severity: 'warning',
      context: { workId: malId, kind, title: String(title || '').slice(0, 120) },
    }).catch(() => {});
  }, [error, malId, kind, title]);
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
  const episodeMeta = useMemo(() => ({
    malId: String(malId || ''),
    workKey: String(malId || ''),
    aired: Math.max(Number(episodeAired) || 0, chapters.length || 0),
    total: totalForNav,
    titles: episodeTitlesMap || {},
    labels: episodeLabelsMap || {},
    current: targetNum,
    poster: posterUrl || imageUrl || '',
    availability: episodeAvailability,
    chapters,
  }), [chapters, episodeAired, episodeAvailability, episodeLabelsMap, episodeTitlesMap, imageUrl, malId, posterUrl, targetNum, totalForNav]);

  const sourceList = useMemo(() => (sources.length ? sources : (source ? [source] : [])), [sources, source]);
  const sourceKey = sourceList.map((item) => item.key).join(',');
  const titlesKey = useMemo(() => (Array.isArray(titles) ? titles.join('\u0001') : ''), [titles]);
  const shownMedia = useMemo(() => sourcePlayerMedia(media, activeSource), [media, activeSource]);

  // Hand a resolved/cached result straight to the player or reader. The
  // fallback list keeps the sidebar complete when a fast direct lookup only
  // carries the requested episode/chapter.
  const applyResolved = useCallback((result, fallbackChapters = initialChapters) => {
    if (!result?.media) return;
    const list = (result.chapters?.length || 0) >= (fallbackChapters?.length || 0)
      ? result.chapters
      : fallbackChapters;
    const safeList = list || [];
    let idx = safeList.findIndex((item) => item?.url === result.chapter?.url);
    if (idx < 0) idx = safeList.findIndex((item) => Number(item?.number) === Number(result.chapter?.number ?? target));
    if (idx < 0) idx = 0;
    setActiveSource(result.source || sourceList[0]);
    setWorks(result.work ? [result.work] : []);
    setChapters(safeList);
    setChapterIndex(idx);
    setMedia(result.media);
    setStep('media');
    setReader(result.media.kind === 'pages'
      ? { pages: result.media.pages, chapter: result.chapter || safeList[idx], index: idx }
      : null);
  }, [initialChapters, sourceList, target]);
  const applyResolvedRef = useRef(null);
  applyResolvedRef.current = applyResolved;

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
    rememberInstantSource(
      { kind, malId, target, preferLang },
      { source: currentSource, chapter, media: result, chapters: chapters.length ? chapters : initialChapters },
    );
    const listIndex = index >= 0 ? index : chapters.findIndex((item) => item.url === chapter.url);
    setChapterIndex(listIndex);
    setMedia(result);
    setStep('media');
    if (result.kind === 'pages') {
      setReader({ pages: result.pages, chapter, index: listIndex });
    }
  }, [activeSource, chapters, initialChapters, kind, malId, preferLang, run, t, target]);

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
      rememberInstantSource(
        { kind, malId, target, preferLang },
        result,
      );
      applyResolved(result);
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
  }, [applyResolved, sourceList, title, titles, kind, target, malId, preferLang]);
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
      const cached = getInstantSource({ kind, malId, target, preferLang });
      if (cached?.media) {
        applyResolvedRef.current?.(cached);
      } else if (chapterUrl) {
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
        malId={malId}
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
    // The player's back/close is an exit, never a tour through the source
    // search, work picker and chapter lists.
    if (step === 'media') { onClose?.(); return; }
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
      <StageShell title={headerTitle} subtitle={subtitle} onClose={onClose} onBack={back} embedded={embedded}>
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
        <MangaReader pages={shownMedia.pages} malId={malId} chapterNumber={chapters[chapterIndex]?.number ?? ''}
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
      return <SmartEmbed media={shownMedia} title={mediaTitle} onBack={back} onClose={onClose} embedded={embedded} />;
    }
    if (shownMedia.kind === 'focus') {
      return <SmartFocus media={shownMedia} title={mediaTitle} onBack={back} onClose={onClose} embedded={embedded} />;
    }
    if (shownMedia.kind === 'external') {
      return <SmartExternal media={shownMedia} title={mediaTitle} target={target}
        sourceName={activeSource?.name || shownMedia.source || ''}
        officialLinks={officialLinks}
        onRetry={auto ? () => resolveAuto() : null}
        onBack={back} onClose={onClose} embedded={embedded} />;
    }
    return <SmartVideo media={shownMedia} title={mediaTitle} onBack={back} onClose={onClose} embedded={embedded}
      workKey={String(malId || title || '')} malId={String(malId || '')} episodeNumber={Number(target) || null}
      episodeLabel={chapters[chapterIndex]?.label || chapters[chapterIndex]?.title || ''}
      episodeMeta={episodeMeta} onSelectEpisode={goEpisode}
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
      episodeLabel={chapters[chapterIndex]?.label || chapters[chapterIndex]?.title || ''} />;
  }

  const filtered = chapters.filter((c) => !chQuery || `${c.label} ${c.number ?? ''}`.toLowerCase().includes(chQuery.toLowerCase()));
  const visible = filtered.slice(0, chShown);

  return (
    <StageShell title={headerTitle} subtitle={subtitle} onClose={onClose} onBack={step === 'search' ? null : back} embedded={embedded}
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
            <ErrorDetails details={autoError || error} context={{ source: 'SmartSource', workId: malId, kind, title: String(title || '').slice(0, 120) }} compact className="mt-2" />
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
