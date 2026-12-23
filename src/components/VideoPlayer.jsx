/**
 * VideoPlayer — Nova Engine v5 (red identity).
 *
 * Plays ONLY direct links the user attached to an episode. No third-party embeds.
 * The next episode is pre-buffered silently (see lib/media/silentCache).
 *
 * Controls: play/pause, ±10s, speed 0.5–2x, Picture-in-Picture,
 * fullscreen, theater mode, skip intro / outro, auto-play next (5 s countdown),
 * audio-track switcher, external subtitles (.srt .vtt .ass) with size / colour /
 * background / position / sync-delay settings, keyboard shortcuts and touch
 * gestures (double-tap seek, vertical swipe: left = brightness, right = volume).
 * Reaching 95 % marks the episode finished and silently drops its cached copy.
 */
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { loadHls } from '../lib/loadHls';
import { appLang, useLang } from '../lib/i18n';
import { base44 } from '@/api/base44Client';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Settings, Monitor, Play, Pause, RotateCcw,
  Volume2, VolumeX, Maximize, Minimize,
  X, Sparkles, PictureInPicture2,
  SkipForward, FastForward, Sun, Subtitles,
  FolderOpen, CloudOff, Repeat, Bell, ExternalLink, Languages, Camera, Link2,
  Keyboard, Gauge, Clapperboard, Youtube, ListVideo,
} from 'lucide-react';
import { addToActivityLog } from '../pages/ActivityLog';
import { getSection } from '../lib/storage';
import { saveContinue } from '../lib/continueStore';
import { parseSubtitles, activeCues, guessLangFromText } from '../lib/media/subtitleCues';
import { useLivePlayerPrefs } from '../hooks/useLivePlayerPrefs';
import ErrorDetails from './diagnostics/ErrorDetails';
import { reportError } from '../lib/errorMonitor';
import { cachedEpisode, prefetchEpisode, finishItem, purgeWork } from '../lib/media/silentCache';
import { getMarks, setMarks } from '../lib/readMarks';
import { openMiniPlayer } from '../lib/miniScreen';
import { getPref, setPref as setPrefLogical, getScopedPref, setScopedPref } from '@/lib/prefs';
import {
  SHORTCUT_ACTIONS, getShortcuts, subscribeShortcuts, getGesturePrefs,
  normalizeKey, openShortcutsHub,
} from '../lib/playerShortcuts';

// ── Constants ────────────────────────────────────────────────────────────────
const SAVE_INTERVAL_MS = 10_000;
const AUTO_NEXT_SEC    = 5;
const COMPLETE_PCT     = 0.90;
const SPEEDS = [0.5, 1, 1.25, 1.5, 2];
const SUB_SIZES = { sm: 16, md: 22, lg: 28, xl: 34 };
const SUB_SIZE_ALIASES = { 'صغير': 'sm', 'متوسط': 'md', 'كبير': 'lg', 'كبير جداً': 'xl' };
const SUB_COLORS = ['#ffffff', '#ffe14d', '#39ff14', '#7dd3fc', '#f0abfc'];
const SUB_STYLES = ['broadcast', 'official', 'outline', 'box', 'clean'];
const SUB_FONT_STACKS = {
  tajawal: "Tajawal, Cairo, 'Noto Sans Arabic', sans-serif",
  cairo: "Cairo, 'Noto Sans Arabic', sans-serif",
  kufi: "'Noto Kufi Arabic', Cairo, sans-serif",
  naskh: "'Noto Naskh Arabic', 'Noto Sans Arabic', serif",
  system: "system-ui, -apple-system, 'Segoe UI', sans-serif",
};
const SUB_STYLE_KEYS = {
  broadcast: 'videoPlayer.styleBroadcast',
  official: 'videoPlayer.styleOfficial',
  outline: 'videoPlayer.styleOutline',
  box: 'videoPlayer.styleBox',
  clean: 'videoPlayer.styleClean',
};
const ACCENT = '#DC143C';
const PLAYER_PURPLE = '#8B5CF6';
const PLAYER_PROGRESS = 'linear-gradient(90deg, #DC143C, #8B5CF6)';


// Display label for a SUB_SIZES key. Stored values are stable ids; only the
// on-screen label follows the app language.
const SUB_SIZE_LABEL_EN = { sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' };
const subSizeLabel = (key, lang) => (lang === 'en' ? (SUB_SIZE_LABEL_EN[key] || key) : (key === 'sm' ? 'صغير' : key === 'md' ? 'متوسط' : key === 'lg' ? 'كبير' : 'كبير جداً'));

// ── Local storage helpers ────────────────────────────────────────────────────
// Read/watched marks live in readMarks.js so they are account-scoped and
// mirrored to the signed-in account (not just this browser).
const loadW = id => [...getMarks('anime', id)].map(Number);
const saveW = (id, arr) => setMarks('anime', id, arr);

const pKey  = (id, ep) => `zord_pos_${id}_${ep}`;
const loadP = (id, ep) => { try { return parseFloat(localStorage.getItem(pKey(id, ep)) || '0'); } catch { return 0; } };
const saveP = (id, ep, t) => { try { localStorage.setItem(pKey(id, ep), String(t)); } catch { /* full */ } };

const directKey = (id, ep) => `zord_direct_${id}_${ep}`;
const subsKey   = (id, ep) => `zord_subs_${id}_${ep}`;
const loadSubsCfg = (id, ep) => { try { return JSON.parse(localStorage.getItem(subsKey(id, ep)) || '[]'); } catch { return []; } };

const PREF_ALIASES = {
  zord_reader_mode: 'readerMode', zord_reader_rtl: 'readerRtl', zord_manga_bg: 'mangaBg',
  zord_quality: 'quality', zord_sub_size: 'subSize', zord_sub_color: 'subColor',
  zord_sub_bg: 'subBg', zord_sub_bg_opacity: 'subBgOpacity', zord_sub_style: 'subStyle', zord_sub_lang: 'subLang', zord_sub_font: 'subFont', zord_autoplay: 'autoplay',
};
const pref = (k, d) => {
  const key = PREF_ALIASES[k] || k;
  const value = PREF_ALIASES[k] ? getPref(key, d) : getScopedPref(key, d, key);
  return value === null || value === undefined ? d : String(value);
};
const setPref = (k, v) => {
  const key = PREF_ALIASES[k] || k;
  if (PREF_ALIASES[k]) setPrefLogical(key, v);
  else setScopedPref(key, v);
};

const fmt = s => {
  if (!s || isNaN(s)) return '0:00';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};

function Toggle({ on, onChange }) {
  return (
    <button onClick={() => onChange(!on)} role="switch" aria-checked={on}
      className="w-10 h-5 rounded-full relative transition-colors flex-shrink-0" style={{ background: on ? ACCENT : 'rgba(255,255,255,0.2)' }}>
      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${on ? 'left-5' : 'left-0.5'}`} />
    </button>
  );
}

const Chip = ({ active, onClick, children }) => (
  <button onClick={onClick} className={`px-2.5 h-7 rounded-lg text-[11px] font-bold ${active ? 'text-white' : 'bg-white/10 text-white/60'}`}
    style={active ? { background: ACCENT } : {}}>{children}</button>
);

function IconBtn({ onClick, label, children, className = '', active = false, onTouch }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.82 }}
      whileHover={{ scale: 1.06 }}
      transition={{ type: 'spring', stiffness: 520, damping: 26 }}
      onClick={(e) => { e.stopPropagation(); onClick?.(); onTouch?.(); }}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={`relative flex items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${active ? 'bg-white/15 text-white ring-1 ring-white/15' : ''} ${className}`}>
      {children}
    </motion.button>
  );
}


// ── Main Component ───────────────────────────────────────────────────────────
export default function VideoPlayer({
  malId, animeTitle, totalEpisodes, onBack, imageUrl, local, onWatchOfficial, genre = '',
  requestedEpisode = null,
  trailer = null,            // { id, site } — official trailer (YouTube)    // { ep, n } — open this episode (n changes on every request)
  officialUrl = null,        // rights-holder page for this exact episode
  officialLabel = '',
  unavailableMessage = null,
  onNotify,
  onEpisodeChange,
  onOpenSource = null,
}) {
  const { t, dir, lang } = useLang();
  const videoRef     = useRef(null);
  const hlsRef       = useRef(null);
  const playerRef    = useRef(null);
  const saveTimerRef = useRef(null);
  const hideUiTimer  = useRef(null);
  const historyIdRef = useRef(null);
  const creatingHistoryRef = useRef(false);
  const revokeRef    = useRef(null);
  const completedRef = useRef(new Set());
  const pictureRef   = useRef(null);
  const seekFxTimer  = useRef(null);
  const previewTimer = useRef(null);
  const subToastTimer = useRef(null);
  const holdTimer    = useRef(null);
  const holdActiveRef = useRef(false);
  const holdPrevRate = useRef(1);
  const clickTimer   = useRef(null);
  const lastMouseUp  = useRef(0);
  const lastSubRef   = useRef(null);

  // Episodes
  const [episode, setEpisode]         = useState(1);
  const [episodeList, setEpisodeList] = useState([]);

  // Source
  const [videoUrl, setVideoUrl]         = useState(null);   // { url, sourceLabel, offline? }
  const [loadingVideo, setLoadingVideo] = useState(true);
  const [failure, setFailure]           = useState(null);   // null | { kind: 'none' | 'permission' | 'error', message }
  const reportedFailureRef = useRef('');
  useEffect(() => {
    if (failure?.kind !== 'error') return;
    const key = `${failure.message}|${failure.details || ''}`;
    if (reportedFailureRef.current === key) return;
    reportedFailureRef.current = key;
    reportError({
      error: failure.cause,
      details: failure.details || failure.message,
      source: 'VideoPlayer',
      notify: false,
      severity: 'warning',
      context: { workId: malId, episode, sourceLabel: videoUrl?.sourceLabel || '' },
    }).catch(() => {});
  }, [failure, malId, episode, videoUrl?.sourceLabel]);
  const [showTrailer, setShowTrailer]   = useState(false);

  // Playback
  const [playing, setPlaying]         = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration]       = useState(0);
  const [volume, setVolume]           = useState(1);
  const [muted, setMuted]             = useState(false);
  const [brightness, setBrightness]   = useState(1);
  const [fullscreen, setFullscreen]   = useState(false);
  const [theater, setTheater]         = useState(false);
  const [pip, setPip]                 = useState(false);
  const [showUi, setShowUi]           = useState(true);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [resumePrompt, setResumePrompt] = useState(null);
  const [panel, setPanel]             = useState(null);     // null | 'settings'
  const [settingsTab, setSettingsTab] = useState('play');
  const [speed, setSpeed]             = useState(1);
  const [quality, setQuality]         = useState('auto');
  const [qualities, setQualities]     = useState([]);
  const [audioTracks, setAudioTracks] = useState([]);       // [{ id, label, lang, active }]
  const [gestureHud, setGestureHud]   = useState(null);     // { kind: 'volume' | 'brightness', value }
  const [seekFx, setSeekFx]           = useState(null);     // { side, total }
  const [seekPreview, setSeekPreview] = useState(null);
  const [subToast, setSubToast]       = useState(null);     // { text, sub }
  const [contextMenu, setContextMenu] = useState(null);     // { x, y }
  const [holdSpeed, setHoldSpeed]     = useState(false);
  const [shortcuts, setShortcuts]     = useState(getShortcuts);
  const [gesturePrefs, setGesturePrefs] = useState(getGesturePrefs);

  // Subtitles
  const [subs, setSubs]               = useState([]);       // [{ id, label, lang, cues }]
  const [hlsSubs, setHlsSubs]         = useState([]);
  const [activeSub, setActiveSub]     = useState(() => pref('zord_sub_lang', appLang())); // sub id, lang code, or 'off'
  const [subSize, setSubSize]         = useState(() => SUB_SIZE_ALIASES[pref('zord_sub_size', 'md')] || pref('zord_sub_size', 'md'));
  const [subColor, setSubColor]       = useState(() => pref('zord_sub_color', '#ffffff'));
  const [subStyle, setSubStyle]       = useState(() => {
    const saved = pref('zord_sub_style', '');
    if (SUB_STYLES.includes(saved)) return saved;
    const savedBg = pref('zord_sub_bg', '__unset__');
    return savedBg === '__unset__' || savedBg === 'false' ? 'broadcast' : 'box';
  });
  const [subFont, setSubFont]         = useState(() => {
    const saved = pref('zord_sub_font', 'tajawal');
    return SUB_FONT_STACKS[saved] ? saved : 'tajawal';
  });
  const [subBg, setSubBg]             = useState(() => {
    const off = pref('zord_sub_bg', '__unset__');
    if (off === 'false') return 0;
    const opacity = pref('zord_sub_bg_opacity', '__unset__');
    if (opacity !== '__unset__') {
      const n = Number(opacity);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
    }
    return off === '__unset__' ? 0 : 0.75;
  });
  const [subOffset, setSubOffset]     = useState(() => {
    const n = Number(pref('zord_sub_offset', '8'));
    return Number.isFinite(n) ? n : 8;
  });   // % from the bottom
  const [subDelay, setSubDelay]       = useState(0);                                            // ms, per episode
  const [directUrl, setDirectUrl]     = useState('');
  const [subDraft, setSubDraft]       = useState({ ar: '', en: '' });

  // Skip + auto-next
  const [autoPlay, setAutoPlayState]  = useState(() => pref('zord_autoplay', 'true') !== 'false');
  const [skipAmount, setSkipAmount]   = useState(() => Number(pref('zord_skip_amount', '85')) || 85);
  const [skipIntroOn, setSkipIntroOn] = useState(() => pref('zord_skip_intro', 'true') !== 'false');
  const [skipOutroOn, setSkipOutroOn] = useState(() => pref('zord_skip_outro', 'true') !== 'false');
  const [autoNextCountdown, setAutoNextCountdown] = useState(null);

  const immersive = fullscreen;   // theater widens the player in the page; only fullscreen overlays the controls
  const epCount  = Math.max(episodeList.length, totalEpisodes || 0);

  // One source of truth for "this episode has started": a play event writes
  // progress immediately (not after the first 10 s interval), so a quick look
  // still appears in Continue Watching and in account history.
  const touchHistory = useCallback((video) => {
    if (!malId || local || !video) return;
    const time = Math.max(0, Math.floor(video.currentTime || 0));
    const total = Math.max(0, Math.floor(video.duration || 0));
    saveP(malId, episode, time);
    saveContinue({
      type: 'anime', malId: String(malId), title: animeTitle, genre,
      imageUrl: imageUrl || null, unit: 'episode', number: episode,
      time, duration: total, episodesTotal: epCount || totalEpisodes || undefined,
    });
    const data = { malId, animeTitle, episodeNumber: episode, currentTime: time, totalEpisodes: epCount || null };
    if (historyIdRef.current) {
      base44.entities.WatchHistory.update(historyIdRef.current, data).catch(() => {});
    } else if (!creatingHistoryRef.current) {
      creatingHistoryRef.current = true;
      base44.entities.WatchHistory.create(data)
        .then(c => { historyIdRef.current = c.id; })
        .catch(() => {})
        .finally(() => { creatingHistoryRef.current = false; });
    }
  }, [malId, local, animeTitle, genre, imageUrl, episode, epCount, totalEpisodes]);
  const nextEp   = epCount > 0 && episode < epCount ? episode + 1 : null;
  const prevEp   = episode > 1 ? episode - 1 : null;
  const canNext = nextEp != null;
  const canPrev = prevEp != null;

  const episodeRef = useRef(episode);
  episodeRef.current = episode;

  // ── Fetch episode list (titles) ───────────────────────────────────────────
  useEffect(() => {
    if (!malId || local) return;
    let cancelled = false;
    (async () => {
      let all = [], page = 1, hasNext = true;
      while (hasNext && page <= 20 && !cancelled) {
        try {
          const r = await fetch(`https://api.jikan.moe/v4/anime/${malId}/episodes?page=${page}`);
          const j = await r.json();
          all = [...all, ...(j.data || [])];
          hasNext = j.pagination?.has_next_page ?? false;
          page++;
          if (hasNext) await new Promise(res => setTimeout(res, 400));
        } catch { hasNext = false; }
      }
      if (!cancelled) setEpisodeList(all);
    })();
    return () => { cancelled = true; };
  }, [malId, local]);

  // ── Watch history (where the user stopped) ────────────────────────────────
  useEffect(() => {
    if (!malId || local) return;
    base44.entities.WatchHistory.filter({ malId })
      .then(results => {
        if (results[0]) {
          historyIdRef.current = results[0].id;
          // The media index knows the current item better; history only fills in.
          if (!userPickedRef.current) setEpisode(results[0].episodeNumber || 1);
        }
      }).catch(() => {});
  }, [malId]);  

  // Library "مكتمل" → every episode counts as watched
  useEffect(() => {
    if (!malId) return;
    const entry = getSection('anime').find(a => a.malId === String(malId));
    if (entry?.status === 'مكتمل') {
      const total = entry.episodes || totalEpisodes || episodeList.length;
      if (total > 0) {
        const merged = [...new Set([...loadW(malId), ...Array.from({ length: total }, (_, i) => i + 1)])];
        saveW(malId, merged);
      }
    }
  }, [malId, totalEpisodes, episodeList.length]);

  // Outside request (tap in the files list)
  useEffect(() => {
    if (requestedEpisode?.ep != null) changeEpisode(requestedEpisode.ep, { fromList: true, openSource: false });
  }, [requestedEpisode?.n]);  

  // ── Subtitles from text ───────────────────────────────────────────────────
  const addSubText = useCallback((text, name, langHint) => {
    const cues = parseSubtitles(text, name);
    if (!cues.length) return null;
    const lang = langHint || guessLangFromText(name, text);
    const id = `${lang}:${name}`;
    setSubs(prev => [...prev.filter(s => s.id !== id), { id, label: `${lang === 'ar' ? 'العربية' : lang === 'en' ? 'English' : lang.toUpperCase()} • ${name}`, lang, cues }]);
    return { id, lang };
  }, []);

  // ── Resolve the source for an episode ─────────────────────────────────────
  const resolveVideo = useCallback(async (ep, interactive = false) => {
    setLoadingVideo(true);
    setFailure(null);
    setShowTrailer(false);
    setVideoUrl(null);
    setPlaying(false);
    setHlsSubs([]);
    setAudioTracks([]);
    setSubs([]);
    setSubDelay(0);
    setResumePrompt(null);
    if (revokeRef.current) { revokeRef.current(); revokeRef.current = null; }

    if (local?.url) {
      for (const s of local.subs || []) {
        if (s.text) addSubText(s.text, s.name || s.label || 'sub', s.lang);
        else if (s.url) fetch(s.url).then(r => r.text()).then(t => addSubText(t, s.name || s.label || 'sub.vtt', s.lang)).catch(() => {});
      }
      setVideoUrl({ url: local.url, sourceLabel: t('videoPlayer.localFile') });
      setLoadingVideo(false);
      return;
    }

    // 1) Silently pre-buffered copy (instant)
    const cached = await cachedEpisode(malId, ep);
    // Another episode was picked while waiting: never load the old one over it.
    if (episodeRef.current !== ep) { if (cached) URL.revokeObjectURL(cached); return; }
    if (cached) {
      revokeRef.current = () => URL.revokeObjectURL(cached);
    }

    // 2) A direct link the user attached to this episode
    const savedSubs = loadSubsCfg(malId, ep);
    setSubDraft({ ar: savedSubs.find(t => t.lang === 'ar')?.url || '', en: savedSubs.find(t => t.lang === 'en')?.url || '' });
    savedSubs.forEach(t => fetch(t.url).then(r => r.text()).then(txt => addSubText(txt, t.url.split('/').pop() || `${t.lang}.vtt`, t.lang)).catch(() => {}));
    const savedDirect = pref(directKey(malId, ep), '');
    setDirectUrl(savedDirect);
    if (cached || savedDirect) {
      setVideoUrl({ url: cached || savedDirect, sourceLabel: '' });
      setLoadingVideo(false);
      // Quietly get the next episode ready (Watching only, invisible).
      const nextLink = pref(directKey(malId, ep + 1), '');
      if (nextLink) prefetchEpisode(malId, ep + 1, nextLink);
      return;
    }

    setFailure({ kind: 'none' });
    setLoadingVideo(false);
  }, [malId, local, addSubText]);

  useEffect(() => {
    if (episode) resolveVideo(episode, false);
  }, [episode, malId, local?.url]);  

  const userPickedRef = useRef(!!requestedEpisode);

  // Leaving before finishing: drop anything cached for this work (silently).
  const finishedRef = useRef(false);
  useEffect(() => () => {
    if (revokeRef.current) revokeRef.current();
    if (malId && !local && !finishedRef.current) purgeWork('anime', String(malId));
  }, []);  

  // ── Attach the source to <video> (HLS or plain) ───────────────────────────
  useEffect(() => {
    if (!videoUrl) return;
    const video = videoRef.current;
    if (!video) return;
    if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }

    const url = videoUrl.url;
    const isHls = /\.m3u8(\?|$)/i.test(url);
    const autoStart = () => video.play().then(() => { setPlaying(true); setAutoplayMuted(false); }).catch(() => {
      // Audible autoplay is blocked until the viewer interacts. Muted playback
      // keeps the timeline moving and exposes a clear Unmute control.
      video.muted = true;
      video.play().then(() => { setPlaying(true); setMuted(true); setAutoplayMuted(true); }).catch(() => {});
    });

    let cancelled = false;
    const attachHls = (Hls) => {
      if (cancelled) return;
      if (!Hls.isSupported()) { video.src = url; autoStart(); return; }
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        setQualities([{ id: -1, label: 'Auto' }, ...data.levels.map((l, i) => ({ id: i, label: l.height ? `${l.height}p` : `Level ${i}` }))]);
        const savedQuality = Number(pref('zord_quality', '-1'));
        if (Number.isFinite(savedQuality) && savedQuality >= 0 && savedQuality < data.levels.length) hls.currentLevel = savedQuality;
        const subsList = (data.subtitleTracks || hls.subtitleTracks || []).map((tr, i) => ({ id: `hls:${i}`, idx: i, lang: String(tr.lang || '').toLowerCase(), label: tr.name || tr.lang || t('videoPlayer.subtitleTrackN', { n: i + 1 }) }));
        setHlsSubs(subsList);
        const wanted = pref('zord_sub_lang', appLang());
        if (wanted !== 'off' && subsList.length) {
          const other = wanted === 'ar' ? 'en' : 'ar';
          let s = subsList.find(x => x.lang.startsWith(wanted)) || subsList.find(x => x.lang.startsWith(other));
          if (s) { hls.subtitleTrack = s.idx; hls.subtitleDisplay = true; }
        }
        autoStart();
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        setAudioTracks((hls.audioTracks || []).map((tr, i) => ({ id: i, label: tr.name || tr.lang || t('videoPlayer.audioTrackN', { n: i + 1 }), lang: tr.lang, active: i === hls.audioTrack })));
      });
      // Recover transient network/media failures before asking the viewer to
      // reload the page. Only a failure that survives both recoveries is final.
      let recovered = 0;
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        if (recovered < 2 && data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          recovered++;
          hls.startLoad();
          return;
        }
        if (recovered < 2 && data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          recovered++;
          hls.recoverMediaError();
          return;
        }
        const errorDetails = data
          ? `HLS ${data.type || 'error'}: ${data.details || 'unknown'}${data.reason ? ` — ${data.reason}` : ''}${data.fatal ? ' (fatal)' : ''}`
          : '';
        setFailure({
          kind: 'error',
          message: t('videoPlayer.streamError'),
          details: errorDetails,
          cause: new Error(errorDetails || t('videoPlayer.streamError')),
        });
      });
      hlsRef.current = hls;
    };
    // hls.js is fetched on demand; without MSE support it falls back to native playback.
    if (isHls) {
      loadHls().then(attachHls).catch((err) => {
        if (!cancelled) setFailure({
          kind: 'error',
          message: t('videoPlayer.streamError'),
          details: `HLS loader: ${err?.message || String(err || '')}`,
          cause: err,
        });
      });
    } else {
      video.src = url;
      autoStart();
    }

    const onMeta = () => {
      video.volume = Math.max(0, Math.min(1, Number(pref('zord_volume', '1')) || 1));
      video.muted = pref('zord_muted', 'false') === 'true';
      video.playbackRate = Number(pref('zord_speed', '1')) || 1;
      const saved = loadP(malId, episodeRef.current);
      if (saved > 30 && video.duration && saved < video.duration - 10) {
        setResumePrompt(saved);
        video.pause();
      } else if (saved > 5 && video.duration && saved < video.duration - 10) video.currentTime = saved;
      // Native multi-audio (Safari, Chromium with the flag)
      const at = video.audioTracks;
      if (at && at.length > 1) {
        const list = [];
        for (let i = 0; i < at.length; i++) list.push({ id: i, label: at[i].label || at[i].language || t('videoPlayer.audioTrackN', { n: i + 1 }), lang: at[i].language, active: at[i].enabled });
        setAudioTracks(list);
      }
    };
    video.addEventListener('loadedmetadata', onMeta, { once: true });
    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', onMeta);
      if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
    };
  }, [videoUrl]);  

  // ── Completion: ending/credits window (≥ 92 %, or last 90 s) ──────────────
  const markWatched = useCallback((ep) => {
    const watched = loadW(malId);
    if (!watched.includes(Number(ep))) saveW(malId, [...watched, Number(ep)]);
  }, [malId]);

  const finishEpisode = useCallback((ep) => {
    if (!malId || local) return;
    const key = `${malId}:${ep}`;
    if (completedRef.current.has(key)) return;
    completedRef.current.add(key);
    finishedRef.current = true;
    markWatched(ep);
    finishItem('anime', String(malId), ep);
  }, [malId, local, markWatched]);

  // ── <video> events ────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onTime = () => {
      setCurrentTime(video.currentTime);
      const d = video.duration;
      if (d > 0 && (video.currentTime / d >= COMPLETE_PCT || (d > 300 && video.currentTime >= d - 90))) {
        finishEpisode(episodeRef.current);
      }
    };
    const onDuration = () => setDuration(video.duration);
    const onPlay  = () => { setPlaying(true); touchHistory(video); };
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      finishEpisode(episodeRef.current);
      if (autoPlay && canNext) setAutoNextCountdown(AUTO_NEXT_SEC);
    };
    const onVol = () => { setVolume(video.volume); setMuted(video.muted); };
    const onError = () => {
      if (!video.currentSrc) return;
      const media = video.error;
      const code = media?.code ? `MediaError ${media.code}` : 'MediaError';
      const detail = `${code}${media?.message ? ` — ${media.message}` : ''}`;
      setFailure({ kind: 'error', message: t('videoPlayer.streamError'), details: detail, cause: new Error(detail) });
    };
    const onEnterPip = () => setPip(true);
    const onLeavePip = () => setPip(false);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('durationchange', onDuration);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    video.addEventListener('volumechange', onVol);
    video.addEventListener('error', onError);
    video.addEventListener('enterpictureinpicture', onEnterPip);
    video.addEventListener('leavepictureinpicture', onLeavePip);
    return () => {
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('durationchange', onDuration);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('volumechange', onVol);
      video.removeEventListener('error', onError);
      video.removeEventListener('enterpictureinpicture', onEnterPip);
      video.removeEventListener('leavepictureinpicture', onLeavePip);
    };
  }, [canNext, autoPlay, finishEpisode, touchHistory]);

  // ── Save progress every 10 s ──────────────────────────────────────────────
  useEffect(() => {
    if (local) return;
    saveTimerRef.current = setInterval(() => {
      const video = videoRef.current;
      if (!video || !malId || video.paused) return;
      touchHistory(video);
    }, SAVE_INTERVAL_MS);
    return () => clearInterval(saveTimerRef.current);
  }, [malId, local, touchHistory]);

  // ── Auto-next countdown ───────────────────────────────────────────────────
  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) { setAutoNextCountdown(null); if (nextEp != null) changeEpisode(nextEp); return; }
    const t = setTimeout(() => setAutoNextCountdown(c => (c == null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [autoNextCountdown]);  

  // ── HUD auto-hide ─────────────────────────────────────────────────────────
  const touchUi = useCallback(() => {
    setShowUi(true);
    clearTimeout(hideUiTimer.current);
    hideUiTimer.current = setTimeout(() => setShowUi(false), 2000);
  }, []);
  useEffect(() => {
    if (playing) { setShowUi(false); clearTimeout(hideUiTimer.current); }
    else touchUi();
    return () => clearTimeout(hideUiTimer.current);
  }, [playing, touchUi]);
  const hudVisible = showUi || !!panel;

  useLivePlayerPrefs({
    subSize: (value) => setSubSize(SUB_SIZE_ALIASES[value] || value),
    subColor: (value) => setSubColor(String(value || '#ffffff')),
    subStyle: (value) => setSubStyle(SUB_STYLES.includes(value) ? value : 'broadcast'),
    subFont: (value) => setSubFont(SUB_FONT_STACKS[value] ? value : 'tajawal'),
    subLang: (value) => setActiveSub(value || 'off'),
    subBgOpacity: (value) => setSubBg(Math.max(0, Math.min(1, Number(value) || 0))),
    subBg: (value) => setSubBg(typeof value === 'boolean' ? (value ? 0.75 : 0) : Math.max(0, Math.min(1, Number(value) || 0))),
    speed: (value) => {
      const next = Math.max(0.25, Math.min(4, Number(value) || 1));
      setSpeed(next);
      if (videoRef.current) videoRef.current.playbackRate = next;
    },
    volume: (value) => {
      const next = Math.max(0, Math.min(1, Number(value) || 0));
      setVolume(next);
      if (videoRef.current) videoRef.current.volume = next;
    },
    brightness: (value) => {
      const next = Math.max(0.2, Math.min(1, Number(value) || 1));
      setBrightness(next);
      if (videoRef.current) videoRef.current.style.filter = `brightness(${next})`;
    },
    theater: (value) => setTheater(Boolean(value)),
    autoplay: (value) => setAutoPlayState(Boolean(value)),
    quality: (value) => setQuality(value || 'auto'),
  });

  // ── Fullscreen / theater / PiP ────────────────────────────────────────────
  useEffect(() => {
    const player = playerRef.current;
    const onChange = () => setFullscreen(document.fullscreenElement === player);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      // Leaving the page while the player owns native fullscreen can leave a
      // black fullscreen surface with no app UI on top of it.
      const fs = document.fullscreenElement;
      if (fs && player?.contains(fs)) {
        try { document.exitFullscreen?.(); } catch { /* ignore */ }
      }
    };
  }, []);

  useEffect(() => {
    const nav = document.getElementById('zord-layout-nav');
    if (nav) nav.style.display = immersive ? 'none' : '';
    return () => { if (nav) nav.style.display = ''; };
  }, [immersive]);

  // Theater mode (YouTube-style): the player breaks out of the page column and
  // fills the whole content area; the page itself keeps scrolling normally.
  const [theaterBox, setTheaterBox] = useState(null);
  useEffect(() => {
    if (!theater) { setTheaterBox(null); return; }
    const measure = () => {
      const el = playerRef.current?.parentElement;
      const main = document.querySelector('main') || document.body;
      if (!el) return;
      const p = el.getBoundingClientRect(), m = main.getBoundingClientRect();
      setTheaterBox({ marginLeft: m.left - p.left, marginRight: p.right - m.right, width: m.width });
    };
    measure();
    window.addEventListener('resize', measure);
    requestAnimationFrame(() => playerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    return () => window.removeEventListener('resize', measure);
  }, [theater]);

  const toggleFull = async () => {
    try {
      if (!document.fullscreenElement) {
        await playerRef.current?.requestFullscreen?.();
        try { await screen.orientation?.lock?.('landscape'); } catch { /* not supported */ }
      } else {
        try { screen.orientation?.unlock?.(); } catch { /* ignore */ }
        await document.exitFullscreen?.();
      }
    } catch { /* ignore */ }
  };
  const toggleTheater = () => setTheater(t => !t);
  const pipSupported = typeof document !== 'undefined' && document.pictureInPictureEnabled;
  const togglePip = async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch { /* not allowed */ }
  };

  // ── Basic controls ────────────────────────────────────────────────────────
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    // No direct/local stream: the page player has nothing to play. Re-open the
    // in-app source player instead of leaving a dead Play button.
    if (!v || (!v.currentSrc && !videoUrl?.url)) {
      if (onOpenSource) onOpenSource(episode);
      return;
    }
    if (v.paused) v.play().catch(() => {}); else v.pause();
  }, [videoUrl, onOpenSource, episode]);
  const seek = useCallback((delta) => {
    const v = videoRef.current;
    if (v && v.duration) v.currentTime = Math.max(0, Math.min(v.duration - 0.1, v.currentTime + delta));
  }, []);

  const captureSeekPreview = useCallback(() => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 192;
      canvas.height = 108;
      canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
      setSeekPreview(canvas.toDataURL('image/jpeg', 0.62));
    } catch {
      setSeekPreview(null);
    }
  }, []);

  // Ripple + accumulated seconds: repeated arrow taps in the same direction
  // show one growing indicator instead of a flickering stack.
  const seekWithFx = useCallback((delta) => {
    seek(delta);
    const side = delta > 0 ? 'right' : 'left';
    setSeekFx(prev => {
      const same = prev && prev.side === side && Date.now() - prev.at < 900;
      return { side, total: same ? prev.total + delta : delta, at: Date.now() };
    });
    clearTimeout(seekFxTimer.current);
    clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(captureSeekPreview, 130);
    seekFxTimer.current = setTimeout(() => { setSeekFx(null); setSeekPreview(null); }, 1100);
  }, [seek, captureSeekPreview]);

  const stepFrame = useCallback((direction) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    if (!v.paused) v.pause();
    v.currentTime = Math.max(0, Math.min(v.duration - 0.01, v.currentTime + direction / 24));
    setCurrentTime(v.currentTime);
  }, []);

  const skipIntroAction = useCallback(() => {
    seekWithFx(skipAmount);
  }, [seekWithFx, skipAmount]);
  const setVol = useCallback((val) => {
    const v = videoRef.current;
    if (!v) return;
    const x = Math.max(0, Math.min(1, val));
    v.volume = x;
    v.muted = x === 0;
    setPref('zord_volume', x);
    setPref('zord_muted', x === 0);
  }, []);
  const toggleMute = useCallback(() => { const v = videoRef.current; if (v) { v.muted = !v.muted; setPref('zord_muted', v.muted); } }, []);
  const setPlaybackSpeed = (s) => { const v = videoRef.current; if (v) v.playbackRate = s; setSpeed(s); setPref('zord_speed', s); };
  const setQualityLevel = (id) => { if (hlsRef.current) hlsRef.current.currentLevel = id; setQuality(id === -1 ? 'auto' : String(id)); setPref('zord_quality', id); };
  const setAudio = (id) => {
    if (hlsRef.current && hlsRef.current.audioTracks?.length) hlsRef.current.audioTrack = id;
    const at = videoRef.current?.audioTracks;
    if (at && at.length) for (let i = 0; i < at.length; i++) at[i].enabled = i === id;
    setAudioTracks(list => list.map(t => ({ ...t, active: t.id === id })));
  };
  const setAutoPlay = (v) => { setAutoPlayState(v); setPref('zord_autoplay', v); };

  // ── Subtitles ─────────────────────────────────────────────────────────────
  const currentSub = useMemo(() => {
    if (activeSub === 'off') return null;
    const other = activeSub === 'ar' ? 'en' : activeSub === 'en' ? 'ar' : null;
    return subs.find(s => s.id === activeSub) || subs.find(s => s.lang === activeSub) || (other ? subs.find(s => s.lang === other) : null) || null;
  }, [subs, activeSub]);

  const applySub = (id) => {
    setActiveSub(id);
    const lang = id === 'off' ? 'off' : (subs.find(s => s.id === id)?.lang || hlsSubs.find(s => s.id === id)?.lang || id);
    setPref('zord_sub_lang', lang);
    if (hlsRef.current && hlsSubs.length) {
      const h = hlsSubs.find(s => s.id === id);
      if (h) { hlsRef.current.subtitleTrack = h.idx; hlsRef.current.subtitleDisplay = true; }
      else { hlsRef.current.subtitleTrack = -1; hlsRef.current.subtitleDisplay = false; }
    }
  };

  const loadSubFile = async (file) => {
    if (!file) return;
    const text = await file.text();
    const added = addSubText(text, file.name);
    if (added) applySub(added.id);
  };

  const cuesNow = currentSub ? activeCues(currentSub.cues, currentTime, subDelay) : [];
  const subPx = SUB_SIZES[subSize] || 22;
  const subtitleLook = useMemo(() => {
    const ink = /^#[0-9a-f]{3,8}$/i.test(subColor) ? subColor : '#fff';
    const plate = subStyle === 'broadcast'
      ? Math.max(subBg, 0.46)
      : subStyle === 'box' ? Math.max(subBg, 0.72)
        : subStyle === 'clean' ? Math.min(subBg, 0.35)
          : subStyle === 'outline' ? 0 : subBg;
    const background = plate > 0 ? `rgba(0,0,0,${plate})` : 'transparent';
    const outlined = subStyle === 'broadcast' || subStyle === 'official' || subStyle === 'outline';
    const shadow = subStyle === 'clean'
      ? '0 1px 3px rgba(0,0,0,.8)'
      : '0 1px 2px rgba(0,0,0,.98), 0 0 4px rgba(0,0,0,.9), 1px 0 2px rgba(0,0,0,.9), -1px 0 2px rgba(0,0,0,.9)';
    return {
      color: ink,
      background,
      fontFamily: SUB_FONT_STACKS[subFont],
      fontWeight: 800,
      lineHeight: 1.32,
      letterSpacing: 0,
      textShadow: shadow,
      WebkitTextStroke: outlined ? '0.55px rgba(0,0,0,.95)' : '0.25px rgba(0,0,0,.65)',
      padding: subStyle === 'broadcast' ? '1px 8px' : subStyle === 'box' ? '1px 7px' : background === 'transparent' ? '0 2px' : '1px 7px',
      borderRadius: subStyle === 'broadcast' || subStyle === 'box' ? 8 : background === 'transparent' ? 0 : 5,
      unicodeBidi: 'plaintext',
    };
  }, [subBg, subColor, subStyle, subFont]);

  const cueCss = useMemo(() => {
    const ink = /^#[0-9a-f]{3,8}$/i.test(subColor) ? subColor : '#fff';
    const plate = subStyle === 'broadcast' ? Math.max(subBg, 0.46) : subStyle === 'box' ? Math.max(subBg, 0.72) : subBg;
    const background = plate > 0 ? `rgba(0,0,0,${plate})` : 'transparent';
    const shadow = subStyle === 'clean'
      ? '0 1px 3px rgba(0,0,0,.8)'
      : '0 1px 2px rgba(0,0,0,.98), 0 0 4px rgba(0,0,0,.9), 1px 0 2px rgba(0,0,0,.9), -1px 0 2px rgba(0,0,0,.9)';
    return `.zord-vp video::cue{font-size:${subPx}px;color:${ink};background:${background};font-family:${SUB_FONT_STACKS[subFont]};font-weight:800;line-height:1.32;text-shadow:${shadow}}`;
  }, [subBg, subColor, subStyle, subPx, subFont]);

  useEffect(() => {
    if (activeSub !== 'off') lastSubRef.current = activeSub;
  }, [activeSub]);

  const showSubToast = useCallback((text, sub = '') => {
    setSubToast({ text, sub });
    clearTimeout(subToastTimer.current);
    subToastTimer.current = setTimeout(() => setSubToast(null), 1700);
  }, []);

  const subForLang = useCallback((lang) => (
    subs.find(s => s.lang === lang) || hlsSubs.find(s => s.lang === lang) || null
  ), [subs, hlsSubs]);

  const toggleSubLang = useCallback(() => {
    const currentLang = currentSub?.lang
      || (activeSub === 'ar' || activeSub === 'en' ? activeSub : '');
    const target = currentLang === 'ar' ? 'en' : 'ar';
    const pick = currentLang === '' ? (subForLang('ar') || subForLang('en')) : subForLang(target);
    if (!pick) {
      showSubToast(
        target === 'ar' ? 'الترجمة العربية غير متاحة' : 'English subtitles are not available',
        target === 'ar' ? 'AI subtitle track missing' : 'لا يوجد مسار إنجليزي',
      );
      return;
    }
    applySub(pick.id);
    const shownLang = pick.lang || target;
    showSubToast(
      shownLang === 'ar' ? 'الترجمة: العربية (AI)' : 'Subtitles: English (Original)',
      shownLang === 'ar' ? 'AI Arabic track' : 'Original English track',
    );
  }, [activeSub, applySub, currentSub, showSubToast, subForLang]);

  const toggleSubs = useCallback(() => {
    if (activeSub === 'off') {
      const pick = lastSubRef.current || subForLang('ar')?.id || subForLang('en')?.id;
      if (!pick) { showSubToast('لا توجد ترجمة محمّلة', 'No subtitle track'); return; }
      applySub(pick);
      showSubToast('تم إظهار الترجمة', 'Subtitles on');
      return;
    }
    lastSubRef.current = activeSub;
    applySub('off');
    showSubToast('تم إخفاء الترجمة', 'Subtitles off');
  }, [activeSub, applySub, showSubToast, subForLang]);

  const cycleSubSize = useCallback((direction) => {
    const sizes = Object.keys(SUB_SIZES);
    const idx = Math.max(0, sizes.indexOf(subSize));
    const next = sizes[Math.max(0, Math.min(sizes.length - 1, idx + direction))];
    setSubSize(next);
    setPref('zord_sub_size', next);
    showSubToast(`حجم الترجمة: ${subSizeLabel(next, lang)}`, `${Math.round((SUB_SIZES[next] / SUB_SIZES.md) * 100)}%`);
  }, [subSize, showSubToast, lang]);

  const saveEpisodeSources = () => {
    setPref(directKey(malId, episode), directUrl.trim());
    const list = [];
    if (subDraft.ar.trim()) list.push({ lang: 'ar', label: 'العربية', url: subDraft.ar.trim() });
    if (subDraft.en.trim()) list.push({ lang: 'en', label: 'English', url: subDraft.en.trim() });
    setPref(subsKey(malId, episode), JSON.stringify(list));
    setPanel(null);
    resolveVideo(episode, false);
  };

  // ── Episode switching ─────────────────────────────────────────────────────
  const changeEpisode = useCallback((ep, opts = {}) => {
    const v = videoRef.current;
    const prev = episodeRef.current;
    if (v && malId && v.currentTime > 0) { saveP(malId, prev, v.currentTime); v.pause(); }
    setAutoNextCountdown(null);
    setPanel(null);
    setShowTrailer(false);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setQualities([]);
    userPickedRef.current = true;
    finishedRef.current = false;
    if (ep === prev && !opts.fromList) return;
    setEpisode(ep);
    onEpisodeChange?.(ep);
    if (malId && !local) {
      addToActivityLog({ id: `anime_${malId}_ep_${ep}`, title: `${animeTitle} — الحلقة ${ep}`, section: 'anime', malId });
    }
    if (ep === prev) resolveVideo(ep, false);
    // The player only owns direct/local playback. When the next/previous
    // episode has no direct link, hand it to SmartSource instead of showing
    // an empty "not available" screen.
    if (onOpenSource && !local && opts.openSource !== false && !pref(directKey(malId, ep), '')) {
      onOpenSource(ep);
    }
  }, [malId, local, animeTitle, onEpisodeChange, resolveVideo, onOpenSource]);

  // ── Keyboard shortcuts (customizable) ─────────────────────────────────────
  useEffect(() => subscribeShortcuts(() => {
    setShortcuts(getShortcuts());
    setGesturePrefs(getGesturePrefs());
  }), []);

  useEffect(() => {
    const h = (e) => {
      const tag = document.activeElement?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || document.activeElement?.isContentEditable) return;
      // A full-screen reader/source overlay owns the keyboard while it is open.
      if (document.querySelector('[data-zord-overlay]')) return;
      if (showTrailer) {
        if (e.key === 'Escape') { e.preventDefault(); setShowTrailer(false); }
        return;
      }
      // A focused control already handles Space/Enter itself; avoid toggling twice.
      if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
      const key = normalizeKey(e);
      if (e.key === '?') { e.preventDefault(); openShortcutsHub(); return; }
      if (e.metaKey || e.altKey) return;
      const arrow = key === 'ArrowLeft' || key === 'ArrowRight';
      if (e.ctrlKey && !arrow) return;

      const action = SHORTCUT_ACTIONS.find(a => (shortcuts[a.id] || []).includes(key));
      if (!action) {
        if (key === 'Escape') {
          if (contextMenu) setContextMenu(null);
          else if (panel) setPanel(null);
          else if (theater) setTheater(false);
        }
        return;
      }

      switch (action.id) {
        case 'playPause': e.preventDefault(); togglePlay(); break;
        case 'seekBack': e.preventDefault(); seekWithFx(e.ctrlKey ? -1 : e.shiftKey ? -15 : -5); break;
        case 'seekForward': e.preventDefault(); seekWithFx(e.ctrlKey ? 1 : e.shiftKey ? 15 : 5); break;
        case 'jumpBack': e.preventDefault(); seekWithFx(-10); break;
        case 'jumpForward': e.preventDefault(); seekWithFx(10); break;
        case 'frameBack': if (videoRef.current?.paused) { e.preventDefault(); stepFrame(-1); } break;
        case 'frameForward': if (videoRef.current?.paused) { e.preventDefault(); stepFrame(1); } break;
        case 'skipIntro': e.preventDefault(); skipIntroAction(); break;
        case 'toggleSubLang': e.preventDefault(); toggleSubLang(); break;
        case 'toggleSubs': e.preventDefault(); toggleSubs(); break;
        case 'subSizeUp': e.preventDefault(); cycleSubSize(1); break;
        case 'subSizeDown': e.preventDefault(); cycleSubSize(-1); break;
        case 'subDelayDown': e.preventDefault(); setSubDelay(d => d - 100); break;
        case 'subDelayUp': e.preventDefault(); setSubDelay(d => d + 100); break;
        case 'volumeUp': {
          e.preventDefault();
          const v = Math.min(1, (videoRef.current?.volume ?? 1) + 0.05);
          setVol(v); setGestureHud({ kind: 'volume', value: v });
          break;
        }
        case 'volumeDown': {
          e.preventDefault();
          const v = Math.max(0, (videoRef.current?.volume ?? 1) - 0.05);
          setVol(v); setGestureHud({ kind: 'volume', value: v });
          break;
        }
        case 'mute': e.preventDefault(); toggleMute(); break;
        case 'fullscreen': e.preventDefault(); toggleFull(); break;
        case 'theater': e.preventDefault(); toggleTheater(); break;
        case 'pip': e.preventDefault(); togglePip(); break;
        case 'nextEpisode': if (canNext) { e.preventDefault(); changeEpisode(nextEp); } break;
        case 'prevEpisode': if (canPrev) { e.preventDefault(); changeEpisode(prevEp); } break;
        default: return;
      }
      touchUi();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [shortcuts, togglePlay, seekWithFx, stepFrame, skipIntroAction, toggleSubLang, toggleSubs, cycleSubSize,
    setVol, toggleMute, toggleFull, toggleTheater, togglePip, canNext, canPrev, nextEp, prevEp, changeEpisode,
    theater, panel, contextMenu, touchUi, showTrailer]);

  useEffect(() => {
    if (!gestureHud) return;
    const t = setTimeout(() => setGestureHud(null), 700);
    return () => clearTimeout(t);
  }, [gestureHud]);

  useEffect(() => {
    if (!trailer?.id) setShowTrailer(false);
  }, [trailer?.id]);

  // ── Touch gestures on the picture ─────────────────────────────────────────
  const gesture = useRef(null);
  const lastTap = useRef({ t: 0, side: null });

  const clearHold = useCallback(() => {
    clearTimeout(holdTimer.current);
    if (holdActiveRef.current) {
      const v = videoRef.current;
      if (v) v.playbackRate = holdPrevRate.current || speed || 1;
      holdActiveRef.current = false;
      setHoldSpeed(false);
    }
  }, [speed]);

  const onSurfaceDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const isMouse = e.pointerType === 'mouse';
    gesture.current = {
      x: e.clientX, y: e.clientY, h: r.height, mouse: isMouse,
      side: e.clientX - r.left < r.width / 2 ? 'left' : 'right',
      startVol: videoRef.current?.muted ? 0 : (videoRef.current?.volume ?? 1),
      startBright: brightness, moved: false, id: e.pointerId,
    };
    if (isMouse && gesturePrefs.holdSpeed !== false) {
      clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(() => {
        const g = gesture.current;
        const v = videoRef.current;
        if (!g || g.moved || !v) return;
        g.held = true;
        holdActiveRef.current = true;
        holdPrevRate.current = v.playbackRate || speed || 1;
        v.playbackRate = 2;
        setHoldSpeed(true);
      }, 350);
    }
  };

  const onSurfaceMove = (e) => {
    const g = gesture.current;
    if (!g) return;
    const dy = g.y - e.clientY, dx = e.clientX - g.x;
    if (g.mouse) {
      if (!g.moved && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        g.moved = true;
        clearTimeout(holdTimer.current);
      }
      return;
    }
    if (!g.moved && Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      g.moved = true;
      g.horizontal = true;
      try { e.currentTarget.setPointerCapture(g.id); } catch { /* ignore */ }
    }
    if (!g.moved && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.3) { g.moved = true; try { e.currentTarget.setPointerCapture(g.id); } catch { /* ignore */ } }
    if (!g.moved) return;
    if (g.horizontal) {
      const seconds = Math.sign(dx) * Math.max(10, Math.round(Math.abs(dx) / 60) * 10);
      g.seekDelta = seconds;
      setSeekFx({ side: dx < 0 ? 'left' : 'right', total: seconds, at: Date.now() });
      return;
    }
    const delta = dy / (g.h * 0.8);
    if (g.side === 'left') {
      const b = Math.max(0.3, Math.min(1.5, g.startBright + delta));
      setBrightness(b);
      setGestureHud({ kind: 'brightness', value: (b - 0.3) / 1.2 });
    } else {
      const v = Math.max(0, Math.min(1, g.startVol + delta));
      setVol(v);
      setGestureHud({ kind: 'volume', value: v });
    }
  };

  const onSurfaceUp = (e) => {
    clearTimeout(holdTimer.current);
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;

    if (holdActiveRef.current) {
      clearHold();
      return;
    }
    if (g.mouse) {
      if (g.moved) return;
      const now = Date.now();
      if (now - lastMouseUp.current < 280) {
        lastMouseUp.current = 0;
        clearTimeout(clickTimer.current);
        toggleFull();
        touchUi();
        return;
      }
      lastMouseUp.current = now;
      clearTimeout(clickTimer.current);
      clickTimer.current = setTimeout(() => {
        if (lastMouseUp.current !== now) return;
        lastMouseUp.current = 0;
        togglePlay();
        touchUi();
      }, 230);
      return;
    }

    if (g.horizontal) {
      seekWithFx(g.seekDelta || 0);
      clearTimeout(seekFxTimer.current);
      seekFxTimer.current = setTimeout(() => setSeekFx(null), 900);
      return;
    }
    if (g.moved) return;
    if (Math.abs(e.clientX - g.x) > 20 || Math.abs(e.clientY - g.y) > 20) return;
    const now = Date.now();
    if (now - lastTap.current.t < 300 && lastTap.current.side === g.side) {
      seekWithFx(g.side === 'left' ? -10 : 10);
      lastTap.current = { t: 0, side: null };
      return;
    }
    lastTap.current = { t: now, side: g.side };
    if (showUi) setShowUi(false); else touchUi();
  };

  const cancelSurface = () => {
    clearTimeout(holdTimer.current);
    clearHold();
    gesture.current = null;
  };

  useEffect(() => () => {
    clearTimeout(holdTimer.current);
    clearTimeout(clickTimer.current);
    clearTimeout(seekFxTimer.current);
    clearTimeout(previewTimer.current);
    clearTimeout(subToastTimer.current);
  }, []);

  // ── Desktop wheel / context menu / screenshot ─────────────────────────────
  useEffect(() => {
    const el = pictureRef.current;
    if (!el) return undefined;
    let last = 0;
    const onWheel = (e) => {
      const horizontal = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (horizontal && gesturePrefs.horizontalSeek !== false) {
        e.preventDefault();
        const now = Date.now();
        if (now - last < 90) return;
        last = now;
        seekWithFx((e.deltaX || e.deltaY) > 0 ? 5 : -5);
        return;
      }
      if (!horizontal && gesturePrefs.wheelVolume !== false) {
        e.preventDefault();
        const v = Math.max(0, Math.min(1, (videoRef.current?.volume ?? 1) + (e.deltaY < 0 ? 0.05 : -0.05)));
        setVol(v);
        setGestureHud({ kind: 'volume', value: v, source: 'wheel' });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [gesturePrefs.horizontalSeek, gesturePrefs.wheelVolume, seekWithFx, setVol]);

  const openContextMenu = (e) => {
    if (showTrailer || gesturePrefs.contextMenu === false) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: Math.min(e.clientX, Math.max(8, window.innerWidth - 244)),
      y: Math.min(e.clientY, Math.max(8, window.innerHeight - 330)),
    });
  };

  useEffect(() => {
    if (!contextMenu) return undefined;
    const close = () => setContextMenu(null);
    window.addEventListener('pointerdown', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [contextMenu]);

  const copyEpisodeLink = async () => {
    const link = `${window.location.origin}/watch/${malId}/${episode}?t=${Math.floor(currentTime)}`;
    try {
      await navigator.clipboard.writeText(link);
      showSubToast('تم نسخ رابط الحلقة', `من ${fmt(currentTime)}`);
    } catch {
      showSubToast('تعذّر نسخ الرابط', 'Clipboard unavailable');
    }
    setContextMenu(null);
  };

  const captureScreenshot = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) { showSubToast('لقطة الشاشة غير متاحة الآن', 'Video not ready'); setContextMenu(null); return; }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
      const a = document.createElement('a');
      a.download = `zord-${malId || 'local'}-ep${episode}-${Math.floor(currentTime)}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      showSubToast('تم حفظ لقطة الشاشة', 'Screenshot saved');
    } catch {
      showSubToast('المصدر يمنع لقطة الشاشة', 'Cross-origin stream');
    }
    setContextMenu(null);
  };

  // ── Scrubbing ─────────────────────────────────────────────────────────────
  const scrubTo = (clientX, el) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    const r = el.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    v.currentTime = pct * v.duration;
    setCurrentTime(v.currentTime);
  };
  const onBarDown = (e) => {
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    scrubTo(e.clientX, el);
    const move = (ev) => scrubTo(ev.clientX, el);
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    touchUi();
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPct = (() => {
    const v = videoRef.current;
    try { if (v && v.buffered?.length && duration) return (v.buffered.end(v.buffered.length - 1) / duration) * 100; } catch { /* ignore */ }
    return 0;
  })();

  // Skip buttons: intro during the first 3 minutes, outro during the last 2.5
  const showSkipIntro = skipIntroOn && duration > 300 && currentTime > 3 && currentTime < 180;
  const showSkipOutro = skipOutroOn && duration > 300 && currentTime > duration - 150 && currentTime < duration - 3;

  const epTitle = episodeList[Math.floor(episode) - 1]?.title || '';
  const qualityLabel = quality === 'auto'
    ? t('videoPlayer.autoLabel')
    : (qualities.find(q => String(q.id) === String(quality))?.label || String(quality));
  const opPct = duration > 0 ? Math.min(18, Math.max(8, (skipAmount / duration) * 100)) : 10;
  const edPct = duration > 0 ? Math.min(96, Math.max(82, ((duration - 90) / duration) * 100)) : 92;
  const castVideo = () => { const v = videoRef.current; if (v?.remote?.prompt) v.remote.prompt().catch(() => {}); };
  const openTrailer = useCallback(() => {
    if (!trailer?.id) return;
    const v = videoRef.current;
    if (v && !v.paused) v.pause();
    clearHold();
    setPanel(null);
    setContextMenu(null);
    setAutoNextCountdown(null);
    setShowTrailer(true);
  }, [trailer?.id, clearHold]);

  const closeTrailer = useCallback(() => {
    setShowTrailer(false);
    touchUi();
  }, [touchUi]);

  const openNova = () => {
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* ignore */ }
    setTheater(false);
    videoRef.current?.pause();
    window.dispatchEvent(new Event('zord_open_nova'));
  };

  // Middle-click on next/previous opens the current stream in the global
  // floating mini-player, so browsing the work does not stop playback.
  const openInMini = (ep = episode) => {
    if (!videoUrl?.url) return;
    const isHls = /\.m3u8(\?|$)/i.test(videoUrl.url);
    openMiniPlayer({
      media: { url: videoUrl.url, type: isHls ? 'hls' : 'video' },
      title: animeTitle || t('videoPlayer.localFile'),
      subtitle: t('videoPlayer.episodeNumber', { n: ep }),
      poster: imageUrl || '',
    });
  };

  const shellClass = fullscreen
    ? 'w-screen h-screen flex flex-col'
    : theater
      ? 'border-y border-white/10 lg:flex lg:h-full lg:flex-col'
      : 'rounded-3xl border border-white/10 lg:flex lg:h-full lg:flex-col';

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div ref={playerRef} className={`relative bg-black overflow-hidden select-none ${shellClass}`} dir="ltr"
      onContextMenu={openContextMenu}
      style={theater && !fullscreen && theaterBox ? { width: theaterBox.width, maxWidth: 'none', marginLeft: -theaterBox.marginLeft, marginRight: -theaterBox.marginRight } : undefined}>

      {/* ── Top bar ── */}
      <div className={`absolute inset-x-0 top-0 z-30 flex items-center gap-2 px-3 sm:gap-3 sm:px-5 py-3 bg-gradient-to-b from-black/90 via-black/55 to-transparent transition-opacity duration-300 ${hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {onBack && (
          <IconBtn onTouch={touchUi} onClick={() => { if (fullscreen) toggleFull(); setTheater(false); onBack(); }} label={t('videoPlayer.back')} className="w-9 h-9 flex-shrink-0">
            <ArrowLeft size={23} />
          </IconBtn>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-white text-[13.5px] sm:text-[15px] font-black leading-tight truncate" dir="auto">{animeTitle}</p>
          <p className="mt-0.5 text-white/55 text-[10.5px] sm:text-[11.5px] truncate" dir="auto">
            {local ? t('videoPlayer.localFile') : `${t('videoPlayer.episodeNumber', { n: episode })}${epTitle ? ` — ${epTitle}` : ''}`}
          </p>
        </div>
        {pipSupported && (
          <IconBtn onTouch={touchUi} onClick={togglePip} label={t('videoPlayer.pip')} active={pip} className="w-9 h-9 flex-shrink-0 hidden sm:flex">
            <PictureInPicture2 size={19} />
          </IconBtn>
        )}
        <IconBtn onTouch={touchUi} onClick={castVideo} label={t('videoPlayer.castToTv')} className="w-9 h-9 flex-shrink-0 hidden md:flex">
          <Monitor size={19} />
        </IconBtn>
      </div>

      {/* ── Picture ── */}
      <div ref={pictureRef}
        className={`relative bg-black ${immersive ? 'flex-1' : theater ? 'w-full' : 'aspect-video mx-1.5 sm:mx-2 rounded-2xl overflow-hidden'} lg:aspect-auto lg:flex-1 lg:min-h-0`}
        style={theater && !immersive ? { height: 'min(78vh, 56.25vw)' } : undefined}
        onMouseMove={touchUi}
        onContextMenu={openContextMenu}>
        {loadingVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-10 gap-3">
            <div className="w-11 h-11 rounded-full border-[3px] animate-spin" style={{ borderColor: `${ACCENT}33`, borderTopColor: ACCENT }} />
            <p className="text-white/50 text-xs" dir={dir}>{t('videoPlayer.loadingEpisode')}</p>
          </div>
        )}

        {failure && !loadingVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-10 gap-3 px-6 text-center overflow-hidden" dir={dir}>
            {imageUrl && (
              <img src={imageUrl} alt="" aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-20 blur-2xl scale-110 pointer-events-none" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-black/45 pointer-events-none" />
            {failure.kind === 'none' && onOpenSource && (
              <button type="button" onClick={() => onOpenSource(episode)}
                aria-label={lang === 'en' ? 'Play episode' : 'تشغيل الحلقة'}
                className="absolute inset-0 z-20 cursor-pointer" />
            )}
            <span className={`relative rounded-full flex items-center justify-center ${failure.kind === 'none' ? 'w-20 h-20 bg-white/[0.035] border border-white/10' : 'w-16 h-16'}`}
              style={failure.kind === 'none' ? undefined : { background: `${ACCENT}1f` }}>
              {failure.kind === 'permission' ? <FolderOpen size={28} style={{ color: ACCENT }} />
                : failure.kind === 'error' ? <CloudOff size={28} style={{ color: ACCENT }} />
                  : <Play size={40} className="text-white/40" />}
            </span>
            {failure.kind === 'permission' ? (
              <div className="relative flex flex-col items-center gap-3">
                <p className="text-white/85 text-sm font-bold">{failure.message}</p>
                <button onClick={() => resolveVideo(episode, true)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold" style={{ background: ACCENT }}>
                  <FolderOpen size={13} /> {t('videoPlayer.allowAccessAndPlay')}
                </button>
              </div>
            ) : (
              <div className="relative flex flex-col items-center gap-2 max-w-sm">
                <p className="text-white/90 text-sm font-black leading-relaxed">
                  {failure.kind === 'error'
                    ? failure.message
                    : unavailableMessage || (officialUrl ? t('videoPlayer.officialOnly') : t('videoPlayer.notAvailableYet'))}
                </p>
                <p className="text-[10px] text-white/35">{animeTitle} • {t('videoPlayer.episodeNumber', { n: episode })}</p>
                {failure.kind !== 'none' && (
                  <ErrorDetails
                    details={failure.details || failure.message}
                    context={{ source: 'VideoPlayer', workId: malId, episode, sourceLabel: videoUrl?.sourceLabel || '' }}
                    compact
                    className="mt-1"
                  />
                )}
                {failure.kind !== 'none' && onOpenSource && (
                  <button onClick={() => onOpenSource(episode)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-2xl text-white text-xs font-black mt-1 active:scale-95 transition-transform"
                    style={{ background: `linear-gradient(135deg, #ff4057, #b30d29)`, boxShadow: '0 10px 24px -12px rgba(220,20,60,.9)' }}>
                    <Play size={13} fill="currentColor" /> {lang === 'en' ? 'Watch in app (Anime4up)' : 'مشاهدة داخل التطبيق (Anime4up)'}
                  </button>
                )}
                {failure.kind !== 'none' && officialUrl && (
                  <a href={officialUrl} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-white/80 text-[11px] font-bold mt-1 bg-white/10 border border-white/10">
                    <ExternalLink size={13} /> {t('videoPlayer.watchOnOfficial', { platform: officialLabel || t('videoPlayer.officialPlatform') })}
                  </a>
                )}
                {failure.kind !== 'none' && !onOpenSource && !officialUrl && onNotify && (
                  <button onClick={() => onNotify(episode)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold mt-1" style={{ background: ACCENT }}>
                    <Bell size={13} /> {t('videoPlayer.notifyMe')}
                  </button>
                )}
                {failure.kind !== 'none' && trailer?.site === 'youtube' && trailer?.id && (
                  <button onClick={openTrailer} className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold mt-1" style={{ background: 'rgba(255,255,255,0.12)' }}>
                    <Play size={13} fill="currentColor" /> {t('videoPlayer.watchOfficialTrailer')}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <style>{cueCss}</style>
        <div className="zord-vp absolute inset-0">
          <video
            ref={videoRef}
            className="absolute inset-0 w-full h-full object-contain"
            style={{ filter: brightness !== 1 ? `brightness(${brightness})` : undefined }}
            playsInline
            preload="metadata"
            poster={imageUrl || undefined}
          />
        </div>

        {/* Gesture / tap surface (sits above the video, below the controls) */}
        {!loadingVideo && !failure && (
          <div className="absolute inset-0 z-[5] touch-none"
            onPointerDown={onSurfaceDown} onPointerMove={onSurfaceMove} onPointerUp={onSurfaceUp}
            onPointerCancel={cancelSurface} onPointerLeave={cancelSurface} />
        )}

        {/* Custom subtitles */}
        {cuesNow.length > 0 && (
          <div className="absolute inset-x-0 z-[6] flex flex-col items-center gap-1 px-4 pointer-events-none"
            style={{ bottom: `${subOffset + (hudVisible && immersive ? 12 : 0)}%` }}>
            {cuesNow.map((c, i) => (
              <span key={`${c.start}-${i}`} dir="auto" className="whitespace-pre-line text-center leading-snug rounded-md px-2 py-0.5 max-w-[92%]"
                style={{
                  ...subtitleLook,
                  fontSize: `${Math.round(fullscreen || theater ? subPx * 1.1 : subPx)}px`,
                }}>
                {c.text}
              </span>
            ))}
          </div>
        )}

        {/* Seek ripple / subtitle toast / hold-speed badge / gesture feedback */}
        <AnimatePresence>
          {seekFx && (
            <motion.div
              key={`${seekFx.side}-${seekFx.total}`}
              initial={{ opacity: 0, scale: 0.72 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 500, damping: 28 }}
              className={`absolute top-1/2 -translate-y-1/2 z-20 ${seekFx.side === 'left' ? 'left-5' : 'right-5'} w-16 h-16 rounded-full bg-white/15 backdrop-blur-md border border-white/15 flex flex-col items-center justify-center text-white pointer-events-none shadow-[0_0_30px_rgba(220,20,60,.25)]`}
            >
              {seekPreview && (
                <img src={seekPreview} alt="" className="absolute bottom-full mb-2 w-32 rounded-lg border border-white/20 object-cover shadow-xl" />
              )}
              <RotateCcw size={20} className={seekFx.side === 'right' ? '-scale-x-100' : ''} style={{ color: ACCENT }} />
              <span className="text-[10px] font-black tabular-nums">{seekFx.total > 0 ? '+' : ''}{seekFx.total}s</span>
            </motion.div>
          )}
          {subToast && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 460, damping: 30 }}
              className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center rounded-xl border border-white/15 bg-black/75 px-4 py-2 text-center text-white backdrop-blur-xl pointer-events-none shadow-xl"
            >
              <span className="text-[11.5px] font-black">{subToast.text}</span>
              {subToast.sub && <span className="mt-0.5 text-[9px] font-bold text-white/45">{subToast.sub}</span>}
            </motion.div>
          )}
          {holdSpeed && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              className="absolute top-4 right-4 z-30 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1.5 text-white backdrop-blur-xl pointer-events-none">
              <Gauge size={13} style={{ color: ACCENT }} />
              <span className="text-[11px] font-black" dir="ltr">2x &gt;&gt;</span>
            </motion.div>
          )}
          {gestureHud && gestureHud.kind === 'volume' && gestureHud.source === 'wheel' && (
            <motion.div initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex h-32 w-9 flex-col items-center justify-end gap-1.5 rounded-full border border-white/15 bg-black/70 px-1.5 py-2 text-white backdrop-blur pointer-events-none">
              <span className="relative w-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
                <span className="absolute inset-x-0 bottom-0 rounded-full" style={{ height: `${Math.round(gestureHud.value * 100)}%`, background: ACCENT }} />
              </span>
              {gestureHud.value === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
              <span className="text-[9px] font-black tabular-nums">{Math.round(gestureHud.value * 100)}</span>
            </motion.div>
          )}
          {gestureHud && !(gestureHud.kind === 'volume' && gestureHud.source === 'wheel') && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute top-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-2 rounded-full bg-black/70 backdrop-blur text-white pointer-events-none">
              {gestureHud.kind === 'volume' ? (gestureHud.value === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />) : <Sun size={16} />}
              <span className="w-28 h-1.5 rounded-full bg-white/20 overflow-hidden">
                <span className="block h-full rounded-full" style={{ width: `${Math.round(gestureHud.value * 100)}%`, background: ACCENT }} />
              </span>
              <span className="text-[11px] font-bold tabular-nums w-8 text-right">{Math.round(gestureHud.value * 100)}%</span>
            </motion.div>
          )}
        </AnimatePresence>

        {resumePrompt && !loadingVideo && !failure && (
          <div className="absolute inset-0 z-[18] flex items-center justify-center bg-black/55 px-5" dir={dir}>
            <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#111216]/95 p-4 text-center shadow-2xl">
              <p className="text-sm font-black text-white">{t('videoPlayer.resumeTitle')}</p>
              <p className="mt-1 text-[11px] text-white/55">{t('videoPlayer.resumeAt', { time: fmt(resumePrompt) })}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => { const v = videoRef.current; if (v) { v.currentTime = resumePrompt; v.play().catch(() => {}); } setResumePrompt(null); }}
                  className="h-10 flex-1 rounded-xl text-xs font-black text-white" style={{ background: ACCENT }}>
                  {t('videoPlayer.resume')}
                </button>
                <button type="button" onClick={() => { const v = videoRef.current; if (v) { v.currentTime = 0; v.play().catch(() => {}); } setResumePrompt(null); }}
                  className="h-10 flex-1 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-black text-white/75">
                  {t('videoPlayer.startOver')}
                </button>
              </div>
            </div>
          </div>
        )}

        {autoplayMuted && playing && (
          <button type="button" onClick={() => { const v = videoRef.current; if (v) { v.muted = false; setMuted(false); } setAutoplayMuted(false); }}
            className="absolute bottom-24 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/20 bg-black/75 px-4 py-2 text-[11px] font-black text-white backdrop-blur">
            {t('videoPlayer.unmute')}
          </button>
        )}

        {/* Big centre play when paused */}
        {!playing && !loadingVideo && !failure && (
          <button onClick={(e) => { e.stopPropagation(); togglePlay(); }} aria-label={t('videoPlayer.play')}
            className="absolute inset-0 m-auto w-16 h-16 rounded-full flex items-center justify-center shadow-2xl z-10"
            style={{ background: `${ACCENT}e6` }}>
            <Play size={28} className="text-white translate-x-0.5" fill="currentColor" />
          </button>
        )}

        {/* Skip intro / outro */}
        {(showSkipIntro || showSkipOutro) && !failure && autoNextCountdown === null && (
          <button onClick={(e) => {
            e.stopPropagation();
            if (showSkipOutro) { const v = videoRef.current; if (v) v.currentTime = Math.max(0, v.duration - 0.5); }
            else seek(skipAmount);
            touchUi();
          }}
            className="absolute right-4 z-20 flex items-center gap-1.5 h-10 px-4 rounded-lg border border-white/25 bg-black/65 text-white text-[11px] font-black backdrop-blur-md transition-colors hover:bg-black/85"
            style={{ bottom: immersive ? '94px' : '16%' }} dir={dir}>
            <SkipForward size={15} /> {showSkipOutro ? t('videoPlayer.skipEnding') : t('videoPlayer.skipOpening')}
          </button>
        )}

        {/* Auto-next countdown */}
        <AnimatePresence>
          {autoNextCountdown !== null && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 flex items-center justify-center bg-black/70" dir={dir}>
              <div className="flex flex-col items-center gap-3 text-center px-6">
                <div className="relative w-20 h-20">
                  <svg viewBox="0 0 36 36" className="w-20 h-20 -rotate-90">
                    <circle cx="18" cy="18" r="16" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="2.5" />
                    <circle cx="18" cy="18" r="16" fill="none" stroke={ACCENT} strokeWidth="2.5" strokeLinecap="round"
                      strokeDasharray={`${(autoNextCountdown / AUTO_NEXT_SEC) * 100.5} 100.5`} style={{ transition: 'stroke-dasharray 1s linear' }} />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-white text-2xl font-black">{autoNextCountdown}</span>
                </div>
                <p className="text-white text-sm font-bold">{t('videoPlayer.nextEpisodeStartsAuto', { n: nextEp })}</p>
                <div className="flex gap-2">
                  <button onClick={() => setAutoNextCountdown(null)} className="px-4 h-9 rounded-xl bg-white/10 text-white text-xs font-bold">{t('videoPlayer.cancel')}</button>
                  <button onClick={() => { setAutoNextCountdown(null); if (nextEp != null) changeEpisode(nextEp); }} className="px-4 h-9 rounded-xl text-white text-xs font-bold" style={{ background: ACCENT }}>{t('videoPlayer.playNow')}</button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Bottom controls ── */}
      <div className={`px-3 sm:px-6 pt-2 pb-3 lg:flex-shrink-0 ${immersive ? `absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/65 to-transparent transition-opacity duration-300 ${hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}` : 'bg-black'}`}>
        {/* progress with OP / episode / ED markers */}
        <div className="relative">
          {duration > 300 && (
            <div className="relative mx-1 h-3 select-none text-[7.5px] font-black uppercase tracking-[0.12em] text-white/45 sm:text-[8.5px]" aria-hidden="true">
              <span className="absolute -translate-x-1/2" style={{ left: `${opPct}%` }}>OP</span>
              <span className="absolute left-1/2 -translate-x-1/2">{lang === 'ar' ? 'الحلقة' : 'EPISODE'}</span>
              <span className="absolute -translate-x-1/2" style={{ left: `${edPct}%` }}>ED</span>
            </div>
          )}
          <div className="h-5 flex items-center cursor-pointer touch-none group" onPointerDown={onBarDown} role="slider" aria-label={t('videoPlayer.progress')}
            aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(currentTime)}>
            <div className="relative w-full h-[3px] rounded-full bg-white/20 transition-all duration-200 group-hover:h-[5px]">
              <div className="absolute inset-y-0 left-0 rounded-full bg-white/30 transition-[width] duration-150" style={{ width: `${bufferedPct}%` }} />
              <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-100" style={{ width: `${progress}%`, background: PLAYER_PROGRESS }} />
              <div className="absolute top-1/2 w-3 h-3 -mt-1.5 -ml-1.5 rounded-full bg-white shadow-lg transition-transform duration-150 group-hover:scale-125" style={{ left: `${progress}%`, boxShadow: `0 0 0 3px ${PLAYER_PURPLE}66` }} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-2.5">
          <IconBtn onTouch={touchUi} onClick={togglePlay} label={playing ? t('videoPlayer.pause') : t('videoPlayer.play')} className="w-9 h-9 sm:w-11 sm:h-11 flex-shrink-0">
            {playing ? <Pause size={23} className="text-white" fill="currentColor" /> : <Play size={23} className="text-white" fill="currentColor" />}
          </IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(-10)} label={t('videoPlayer.seekBack10')} className="flex-shrink-0 w-9 h-9 sm:w-10 sm:h-10">
            <span className="relative inline-flex items-center justify-center">
              <RotateCcw size={21} strokeWidth={1.8} className="text-white/85" />
              <span className="absolute text-[7px] font-black leading-none text-white/85">10</span>
            </span>
          </IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(10)} label={t('videoPlayer.seekFwd10')} className="flex-shrink-0 w-9 h-9 sm:w-10 sm:h-10">
            <span className="relative inline-flex items-center justify-center">
              <RotateCcw size={21} strokeWidth={1.8} className="-scale-x-100 text-white/85" />
              <span className="absolute text-[7px] font-black leading-none text-white/85">10</span>
            </span>
          </IconBtn>

          <div className="hidden items-center gap-1.5 min-w-0 sm:flex">
            <IconBtn onTouch={touchUi} onClick={toggleMute} label={t('videoPlayer.volume')} className="w-9 h-9 sm:w-10 sm:h-10 flex-shrink-0">
              {muted || volume === 0 ? <VolumeX size={20} className="text-white/85" /> : <Volume2 size={20} className="text-white/85" />}
            </IconBtn>
            <input type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume}
              onChange={e => setVol(parseFloat(e.target.value))} aria-label={t('videoPlayer.volumeLevel')}
              className="hidden sm:block w-20 md:w-24 h-1.5 cursor-pointer" style={{ accentColor: PLAYER_PURPLE }} />
          </div>

          <span className="flex-shrink-0 text-[10px] sm:text-[12px] font-bold text-white/85 tabular-nums" dir="ltr">
            {fmt(currentTime)} <span className="text-white/35">/</span> {fmt(duration)}
          </span>

          <div className="flex-1" />

          {!local && canNext && (
            <button onClick={(e) => { e.stopPropagation(); changeEpisode(nextEp); touchUi(); }}
              onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); openInMini(nextEp || episode); } }}
              title={t('videoPlayer.middleClickMini')}
              className="hidden h-9 items-center gap-1 rounded-lg px-1.5 text-white/85 hover:bg-white/10 hover:text-white active:scale-95 sm:flex sm:px-2">
              <SkipForward size={19} />
              <span className="hidden sm:inline text-[11px] font-bold">{t('videoPlayer.next')}</span>
            </button>
          )}
          {!local && epCount > 0 && (
            <button onClick={(e) => { e.stopPropagation(); setPanel(p => (p === 'episodes' ? null : 'episodes')); touchUi(); }}
              aria-label={t('videoPlayer.episodesList')}
              className="flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg px-1.5 text-white/85 hover:bg-white/10 hover:text-white active:scale-95 sm:px-2">
              <ListVideo size={19} />
              <span className="hidden sm:inline text-[11px] font-bold">{t('videoPlayer.episodesList')}</span>
            </button>
          )}
          <button onClick={(e) => { e.stopPropagation(); setPanel(p => (p === 'settings' ? null : 'settings')); touchUi(); }}
            aria-label={t('videoPlayer.playerSettings')}
            className={`flex h-9 min-w-9 flex-shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-white/85 transition-colors hover:bg-white/10 hover:text-white sm:px-2 ${panel === 'settings' ? 'bg-white/10 text-white' : ''}`}>
            <Settings size={19} />
            <span className="hidden sm:inline text-[11px] font-bold">{t('videoPlayer.playerSettings')}</span>
          </button>
          <button onClick={(e) => { e.stopPropagation(); setSettingsTab('play'); setPanel('settings'); touchUi(); }}
            className="hidden sm:flex h-9 items-center rounded-lg px-1.5 text-[10.5px] font-bold text-white/70 hover:bg-white/10 hover:text-white">
            {qualityLabel}
          </button>
          <IconBtn onTouch={touchUi} onClick={toggleFull} label={t('videoPlayer.fullscreen')} className="w-9 h-9 sm:w-11 sm:h-11 flex-shrink-0">
            {fullscreen ? <Minimize size={21} /> : <Maximize size={21} />}
          </IconBtn>
        </div>

        {!immersive && !local && (
          <div className="mt-1 flex items-center justify-between gap-2 text-[9.5px] text-white/35">
            <span className="truncate">{videoUrl?.sourceLabel || t('videoPlayer.autoLabel')}</span>
            <button onClick={() => setAutoPlay(!autoPlay)} className={`flex items-center gap-1 ${autoPlay ? 'text-white/70' : 'text-white/35'}`}>
              <Repeat size={11} /> {t('videoPlayer.autoLabel')}
            </button>
          </div>
        )}
      </div>

      {showTrailer && trailer?.id && (
        <motion.div
          key="trailer-stage"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="absolute inset-0 z-[80] overflow-hidden bg-black"
          dir="ltr"
        >
          {imageUrl && (
            <img src={imageUrl} alt="" aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-2xl" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/10 to-black/80" />
          <iframe
            title={t('videoPlayer.officialTrailer')}
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1&controls=1`}
            className="absolute inset-0 h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          />
          <div className="absolute inset-x-0 top-0 z-10 flex items-start gap-2 bg-gradient-to-b from-black/90 via-black/55 to-transparent p-2.5 sm:p-3">
            <button onClick={closeTrailer} aria-label={t('videoPlayer.closeTrailer')}
              className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-transform active:scale-90 hover:bg-black/80">
              <X size={18} />
            </button>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-white/45">{t('videoPlayer.officialTrailer')}</p>
              <p className="truncate text-[13px] font-black text-white">{animeTitle}</p>
            </div>
            <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(trailer.id)}`} target="_blank" rel="noopener noreferrer"
              className="mt-0.5 flex h-9 flex-shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 text-[10px] font-black text-white/75 backdrop-blur-md hover:text-white">
              <Youtube size={14} className="text-red-400" /> <span className="hidden sm:inline">YouTube</span>
            </a>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center gap-2 bg-gradient-to-t from-black/90 via-black/35 to-transparent px-3 pb-3 pt-12">
            <span className="flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-600/20 px-2.5 py-1 text-[9.5px] font-black text-red-200">
              <Clapperboard size={11} /> {t('videoPlayer.trailerPromo')}
            </span>
            <span className="text-[10px] font-bold text-white/45">{t('videoPlayer.trailerHint')}</span>
          </div>
        </motion.div>
      )}

      {/* ── Custom right-click menu ── */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 520, damping: 30 }}
            style={{ left: contextMenu.x, top: contextMenu.y, transformOrigin: 'top left' }}
            onPointerDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed z-[300] w-[236px] overflow-hidden rounded-2xl border border-white/12 bg-[#0b0b0f]/95 p-1.5 text-white shadow-2xl ring-1 ring-white/5 backdrop-blur-2xl"
            dir={dir}
          >
            <div className="flex items-center gap-2 px-2 pb-1.5 pt-1">
              <Sparkles size={13} style={{ color: ACCENT }} />
              <span className="text-[10px] font-black text-white/60">{t('videoPlayer.quickMenu')}</span>
            </div>
            <button onClick={() => { toggleSubLang(); setContextMenu(null); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold text-white/80 hover:bg-white/[0.07]">
              <Languages size={14} style={{ color: ACCENT }} />
              {currentSub?.lang === 'en' ? t('videoPlayer.subtitleArabic') : t('videoPlayer.subtitleEnglish')}
            </button>
            <div className="my-1 h-px bg-white/[0.07]" />
            <div className="flex items-center justify-between gap-1 px-1 pb-1">
              {SPEEDS.map(sp => (
                <button key={sp} onClick={() => { setPlaybackSpeed(sp); setContextMenu(null); }}
                  className={`h-7 flex-1 rounded-lg text-[10px] font-black ${speed === sp ? 'text-white' : 'text-white/50 hover:bg-white/[0.07]'}`}
                  style={speed === sp ? { background: ACCENT } : {}}>
                  {sp}x
                </button>
              ))}
            </div>
            <div className="my-1 h-px bg-white/[0.07]" />
            {trailer?.id && (
              <button onClick={() => { setContextMenu(null); openTrailer(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold text-white/80 hover:bg-white/[0.07]">
                <Clapperboard size={14} style={{ color: ACCENT }} /> {t('videoPlayer.watchOfficialTrailer')}
              </button>
            )}
            {!local && (
              <button onClick={() => { setContextMenu(null); openNova(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold text-white/80 hover:bg-white/[0.07]">
                <Sparkles size={14} style={{ color: ACCENT }} /> Nova
              </button>
            )}
            <button onClick={() => { setContextMenu(null); castVideo(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold text-white/80 hover:bg-white/[0.07]">
              <Monitor size={14} /> {t('videoPlayer.castToTv')}
            </button>
            <button onClick={captureScreenshot} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold text-white/80 hover:bg-white/[0.07]">
              <Camera size={14} /> {t('videoPlayer.screenshot')}
            </button>
            <button onClick={copyEpisodeLink} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold text-white/80 hover:bg-white/[0.07]">
              <Link2 size={14} /> {t('videoPlayer.copyAtTime')}
            </button>
            <button onClick={() => { setContextMenu(null); openShortcutsHub(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold text-white/80 hover:bg-white/[0.07]">
              <Keyboard size={14} /> {t('videoPlayer.shortcutsGuide')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Episodes panel ── */}
      <AnimatePresence>
        {panel === 'episodes' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" dir={dir}>
            <button type="button" aria-label={t('videoPlayer.close')} className="absolute inset-0" onClick={() => setPanel(null)} />
            <motion.div initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 12, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="relative w-full max-w-3xl max-h-[80vh] overflow-hidden rounded-2xl border border-white/10 bg-[#0d0b14]/95 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-black text-white">{t('videoPlayer.episodesList')}</p>
                  <p className="mt-0.5 truncate text-[10px] text-white/40" dir="auto">{animeTitle}</p>
                </div>
                <button type="button" onClick={() => setPanel(null)} aria-label={t('videoPlayer.close')}
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/60 hover:text-white">
                  <X size={15} />
                </button>
              </div>
              <div className="grid max-h-[calc(80vh-72px)] grid-cols-5 gap-1.5 overflow-y-auto p-3 sm:grid-cols-8 md:grid-cols-10">
                {Array.from({ length: Math.max(1, epCount) }, (_, i) => i + 1).map((n) => {
                  const active = Number(n) === Number(episode);
                  const title = episodeList[n - 1]?.title || '';
                  return (
                    <button key={n} type="button" onClick={() => { changeEpisode(n); setPanel(null); }}
                      title={title || undefined}
                      className={`flex h-10 items-center justify-center rounded-lg border text-[11px] font-black tabular-nums transition-colors ${active ? 'border-transparent text-white' : 'border-white/[0.07] bg-white/[0.03] text-white/60 hover:border-white/20 hover:text-white'}`}
                      style={active ? { background: ACCENT } : undefined}>
                      {n}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Settings panel ── */}
      <AnimatePresence>
        {panel === 'settings' && (
          <motion.div initial={{ opacity: 0, y: 14, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className={`${immersive ? 'absolute inset-y-0 right-0 z-[60] w-[min(390px,92vw)] overflow-y-auto rounded-none border-l border-white/10 shadow-2xl' : 'border-t border-white/10 lg:absolute lg:inset-y-0 lg:right-0 lg:z-[60] lg:w-[390px] lg:overflow-y-auto lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-2xl'} bg-[#0a090f]/95 backdrop-blur-2xl px-4 py-4 sm:p-5`} dir={dir}
            onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-white/80">
                  <Settings size={18} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-black text-white">{t('videoPlayer.playerSettings')}</p>
                  <p className="mt-0.5 truncate text-[10px] text-white/40">{t('videoPlayer.settingsHint')}</p>
                </div>
              </div>
              <button onClick={() => setPanel(null)}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/50 transition-colors hover:text-white"
                aria-label={t('videoPlayer.close')}><X size={16} /></button>
            </div>
            <div className="flex gap-1 mb-4 bg-white/5 rounded-xl p-1">
              {[['play', t('videoPlayer.tabPlay'), FastForward], ['subs', t('videoPlayer.tabSubs'), Subtitles], ['audio', t('videoPlayer.tabAudio'), Volume2], ...(local ? [] : [['source', t('videoPlayer.tabSource'), FolderOpen]])].map(([k, l, I]) => (
                <button key={k} onClick={() => setSettingsTab(k)}
                  className={`flex-1 flex items-center justify-center gap-1 h-8 rounded-lg text-[11px] font-bold transition-all active:scale-95 ${settingsTab === k ? 'text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
                  style={settingsTab === k ? { background: ACCENT } : {}}>
                  <I size={12} /> {l}
                </button>
              ))}
            </div>

            {settingsTab === 'play' && (
              <div className="space-y-4">
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.speed')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SPEEDS.map(sp => <Chip key={sp} active={speed === sp} onClick={() => setPlaybackSpeed(sp)}>{sp}x</Chip>)}
                  </div>
                </div>
                {qualities.length > 1 && (
                  <div>
                    <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.quality')}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {qualities.map(q => {
                        const on = String(quality) === String(q.id === -1 ? 'auto' : q.id);
                        return <Chip key={q.id} active={on} onClick={() => setQualityLevel(q.id)}>{q.label}</Chip>;
                      })}
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
                  <div>
                    <p className="text-white/80 text-xs font-bold">{t('videoPlayer.autoNextToggleLabel')}</p>
                    <p className="text-white/40 text-[10px]">{t('videoPlayer.autoNextToggleDesc')}</p>
                  </div>
                  <Toggle on={autoPlay} onChange={setAutoPlay} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-white/80 text-xs font-bold">{t('videoPlayer.skipIntroToggle')}</p>
                  <Toggle on={skipIntroOn} onChange={v => { setSkipIntroOn(v); setPref('zord_skip_intro', v); }} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-white/80 text-xs font-bold">{t('videoPlayer.skipOutroToggle')}</p>
                  <Toggle on={skipOutroOn} onChange={v => { setSkipOutroOn(v); setPref('zord_skip_outro', v); }} />
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.skipIntroAmount', { n: skipAmount })}</p>
                  <input type="range" min={30} max={150} step={5} value={skipAmount}
                    onChange={e => { const v = Number(e.target.value); setSkipAmount(v); setPref('zord_skip_amount', v); }}
                    className="w-full" style={{ accentColor: ACCENT }} />
                </div>
<div className="pt-3 border-t border-white/10 flex flex-wrap gap-2">
                  {trailer?.id && (
                    <button type="button" onClick={openTrailer} className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-[10.5px] font-bold text-white/75 hover:text-white">
                      <Clapperboard size={13} style={{ color: ACCENT }} /> {t('videoPlayer.watchOfficialTrailer')}
                    </button>
                  )}
                  {!local && (
                    <button type="button" onClick={openNova} className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-[10.5px] font-bold text-white/75 hover:text-white">
                      <Sparkles size={13} style={{ color: ACCENT }} /> Nova
                    </button>
                  )}
                </div>
<div className="pt-3 border-t border-white/10">
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.keyboardShortcuts')}</p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
                    {[['Space', t('videoPlayer.shortcutPlayPause')], ['← →', t('videoPlayer.shortcutSeek10')], ['↑ ↓', t('videoPlayer.volume')], ['F', t('videoPlayer.fullscreen')], ['M', t('videoPlayer.shortcutMute')], ['T', t('videoPlayer.theaterMode')], ['P', t('videoPlayer.pip')]].map(([k, l]) => (
                      <div key={k} className="flex items-center justify-between gap-2">
                        <span className="text-white/55">{l}</span>
                        <kbd dir="ltr" className="px-1.5 py-0.5 rounded bg-white/10 text-white/80 font-mono text-[10px]">{k}</kbd>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {settingsTab === 'subs' && (
              <div className="space-y-4">
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.subtitleFile')}</p>
                  <div className="flex flex-col gap-1.5">
                    <button onClick={() => applySub('off')} className={`text-right px-3 h-8 rounded-lg text-[11px] font-bold ${activeSub === 'off' ? 'text-white' : 'bg-white/10 text-white/60'}`} style={activeSub === 'off' ? { background: ACCENT } : {}}>{t('videoPlayer.noSubtitle')}</button>
                    {subs.map(s => (
                      <button key={s.id} onClick={() => applySub(s.id)} dir="auto"
                        className={`text-right px-3 h-8 rounded-lg text-[11px] font-bold truncate ${currentSub?.id === s.id ? 'text-white' : 'bg-white/10 text-white/60'}`}
                        style={currentSub?.id === s.id ? { background: ACCENT } : {}}>{s.label}</button>
                    ))}
                    {hlsSubs.map(s => (
                      <button key={s.id} onClick={() => applySub(s.id)} className={`text-right px-3 h-8 rounded-lg text-[11px] font-bold ${activeSub === s.id ? 'text-white' : 'bg-white/10 text-white/60'}`} style={activeSub === s.id ? { background: ACCENT } : {}}>{s.label} {t('videoPlayer.fromStream')}</button>
                    ))}
                  </div>
                  <label className="mt-2 flex items-center justify-center gap-2 w-full py-2 rounded-lg bg-white/10 text-white text-[11px] font-bold cursor-pointer">
                    <Subtitles size={13} /> {t('videoPlayer.addSubtitleFile')}
                    <input type="file" accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; loadSubFile(f); }} />
                  </label>
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.subtitleStyle')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SUB_STYLES.map((style) => (
                      <Chip key={style} active={subStyle === style} onClick={() => {
                        setSubStyle(style);
                        setPref('zord_sub_style', style);
                        if (style === 'broadcast') {
                          setSubColor('#ffffff'); setPref('zord_sub_color', '#ffffff');
                          setSubBg(0.55); setPref('zord_sub_bg_opacity', 0.55); setPref('zord_sub_bg', true);
                        } else if (style === 'official') {
                          setSubColor('#ffffff'); setPref('zord_sub_color', '#ffffff');
                          setSubBg(0); setPref('zord_sub_bg_opacity', 0); setPref('zord_sub_bg', false);
                        } else if (style === 'outline') {
                          setSubBg(0); setPref('zord_sub_bg_opacity', 0); setPref('zord_sub_bg', false);
                        } else if (style === 'box') {
                          setSubBg(0.75); setPref('zord_sub_bg_opacity', 0.75); setPref('zord_sub_bg', true);
                        } else if (style === 'clean') {
                          setSubBg(0.35); setPref('zord_sub_bg_opacity', 0.35); setPref('zord_sub_bg', true);
                        }
                      }}>{t(SUB_STYLE_KEYS[style])}</Chip>
                    ))}
                  </div>
                  <p className="mt-1 text-[9.5px] leading-relaxed text-white/30">{t('videoPlayer.styleHint')}</p>
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.subtitleFont')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      ['tajawal', lang === 'ar' ? 'طجوال (واضح)' : 'Tajawal (clear)'],
                      ['cairo', 'Cairo'],
                      ['kufi', lang === 'ar' ? 'كوفي' : 'Kufi'],
                      ['naskh', lang === 'ar' ? 'نسخ' : 'Naskh'],
                      ['system', lang === 'ar' ? 'خط النظام' : 'System'],
                    ].map(([id, label]) => (
                      <Chip key={id} active={subFont === id} onClick={() => { setSubFont(id); setPref('zord_sub_font', id); }}>{label}</Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.fontSize')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.keys(SUB_SIZES).map(sz => <Chip key={sz} active={subSize === sz} onClick={() => { setSubSize(sz); setPref('zord_sub_size', sz); }}>{subSizeLabel(sz, lang)}</Chip>)}
                  </div>
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.textColor')}</p>
                  <div className="flex gap-2">
                    {SUB_COLORS.map(c => (
                      <button key={c} onClick={() => { setSubColor(c); setPref('zord_sub_color', c); }} aria-label={c}
                        className="w-7 h-7 rounded-full border-2" style={{ background: c, borderColor: subColor === c ? ACCENT : 'rgba(255,255,255,0.2)' }} />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.bgOpacity', { pct: Math.round(subBg * 100) })}</p>
                  <input type="range" min={0} max={1} step={0.05} value={subBg}
                    onChange={e => { const v = Number(e.target.value); setSubBg(v); setPref('zord_sub_bg_opacity', v); setPref('zord_sub_bg', v > 0); }}
                    className="w-full" style={{ accentColor: ACCENT }} />
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.bottomOffset', { pct: subOffset })}</p>
                  <input type="range" min={0} max={40} step={1} value={subOffset}
                    onChange={e => { const v = Number(e.target.value); setSubOffset(v); setPref('zord_sub_offset', v); }}
                    className="w-full" style={{ accentColor: ACCENT }} />
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.subtitleSync', { sign: subDelay > 0 ? '+' : '', ms: subDelay })}</p>
                  <div className="flex items-center gap-1.5" dir="ltr">
                    {[-500, -100, 100, 500].map(d => (
                      <button key={d} onClick={() => setSubDelay(x => x + d)} className="flex-1 h-8 rounded-lg bg-white/10 text-white/80 text-[11px] font-bold">{d > 0 ? '+' : ''}{d}</button>
                    ))}
                    <button onClick={() => setSubDelay(0)} className="px-2 h-8 rounded-lg bg-white/10 text-white/60 text-[11px] font-bold">0</button>
                  </div>
                  <p className="text-white/35 text-[10px] mt-1">{t('videoPlayer.syncHint')}</p>
                </div>
              </div>
            )}

            {settingsTab === 'audio' && (
              <div className="space-y-2">
                {audioTracks.length > 1 ? audioTracks.map(tr => (
                  <button key={tr.id} onClick={() => setAudio(tr.id)} dir="auto"
                    className={`w-full text-right px-3 h-9 rounded-lg text-xs font-bold ${tr.active ? 'text-white' : 'bg-white/10 text-white/60'}`}
                    style={tr.active ? { background: ACCENT } : {}}>{tr.label}{tr.lang ? ` (${tr.lang})` : ''}</button>
                )) : (
                  <p className="text-white/45 text-xs leading-relaxed">{t('videoPlayer.singleAudioTrack')}</p>
                )}
              </div>
            )}

            {settingsTab === 'source' && !local && (
              <div className="space-y-2">
                <p className="text-white/60 text-xs font-bold">{t('videoPlayer.directLinkLabel')}</p>
                <input value={directUrl} onChange={e => setDirectUrl(e.target.value)} dir="ltr" placeholder="https://example.com/episode.mp4"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
                <input value={subDraft.ar} onChange={e => setSubDraft(d => ({ ...d, ar: e.target.value }))} dir="ltr" placeholder={t('videoPlayer.arSubPlaceholder')}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
                <input value={subDraft.en} onChange={e => setSubDraft(d => ({ ...d, en: e.target.value }))} dir="ltr" placeholder={t('videoPlayer.enSubPlaceholder')}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
                <button onClick={saveEpisodeSources} className="w-full py-2 rounded-lg text-white text-[11px] font-bold" style={{ background: ACCENT }}>{t('videoPlayer.saveAndPlay')}</button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
