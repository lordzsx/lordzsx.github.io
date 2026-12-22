/**
 * VideoPlayer — Nova Engine v4 (purple identity).
 *
 * Plays ONLY direct links the user attached to an episode. No third-party embeds.
 * The next episode is pre-buffered silently (see lib/media/silentCache).
 *
 * Controls: play/pause, ±10s / ±30s, speed 0.5–2x, Picture-in-Picture,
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
  ChevronLeft, ChevronRight, List, X, Sparkles, PictureInPicture2,
  RectangleHorizontal, SkipForward, FastForward, Sun, Subtitles, Captions,
  FolderOpen, CloudOff, Repeat, Bell, ExternalLink,
} from 'lucide-react';
import { addToActivityLog } from '../pages/ActivityLog';
import { getSection } from '../lib/storage';
import EpisodeGrid from './EpisodeGrid';
import { saveContinue } from '../lib/continueStore';
import { parseSubtitles, activeCues, guessLangFromText } from '../lib/media/subtitleCues';
import { cachedEpisode, prefetchEpisode, finishItem, purgeWork } from '../lib/media/silentCache';
import { getMarks, setMarks, MARKS_EVENT } from '../lib/readMarks';

// ── Constants ────────────────────────────────────────────────────────────────
const SAVE_INTERVAL_MS = 10_000;
const AUTO_NEXT_SEC    = 5;
const COMPLETE_PCT     = 0.92;
const SPEEDS = [0.5, 1, 1.25, 1.5, 2];
const SUB_SIZES = { 'صغير': 16, 'متوسط': 22, 'كبير': 28, 'كبير جداً': 34 };
const SUB_COLORS = ['#ffffff', '#ffe14d', '#39ff14', '#7dd3fc', '#f0abfc'];
const ACCENT = '#7c3aed';

// Display label for a SUB_SIZES key -- the key itself (an Arabic word) is the
// stored/matched value and must never change; only its on-screen label follows
// the app language.
const SUB_SIZE_LABEL_EN = { 'صغير': 'Small', 'متوسط': 'Medium', 'كبير': 'Large', 'كبير جداً': 'Extra large' };
const subSizeLabel = (key, lang) => (lang === 'en' ? (SUB_SIZE_LABEL_EN[key] || key) : key);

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

const pref = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* ignore */ } };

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
    <button onClick={(e) => { e.stopPropagation(); onClick?.(); onTouch?.(); }} aria-label={label} title={label}
      className={`flex items-center justify-center rounded-full text-white/90 hover:text-white active:scale-90 transition-transform ${active ? 'bg-white/15' : ''} ${className}`}>
      {children}
    </button>
  );
}

function SeekIcon({ fwd, n }) {
  return (
    <span className="relative inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9">
      <RotateCcw size={27} strokeWidth={1.8} className={fwd ? '-scale-x-100' : ''} style={{ color: ACCENT }} />
      <span className="absolute text-[10px] font-black text-white" style={{ marginTop: 2 }}>{n}</span>
    </span>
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

  // Episodes
  const [episode, setEpisode]         = useState(1);
  const [episodeList, setEpisodeList] = useState([]);
  const [loadingEps, setLoadingEps]   = useState(!!malId);
  const [watchedEps, setWatchedEps]   = useState(() => loadW(malId));

  useEffect(() => {
    if (!malId) return;
    const sync = () => setWatchedEps(loadW(malId));
    window.addEventListener(MARKS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(MARKS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [malId]);

  // Source
  const [videoUrl, setVideoUrl]         = useState(null);   // { url, sourceLabel, offline? }
  const [loadingVideo, setLoadingVideo] = useState(true);
  const [failure, setFailure]           = useState(null);   // null | { kind: 'none' | 'permission' | 'error', message }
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
  const [panel, setPanel]             = useState(null);     // null | 'settings' | 'episodes'
  const [settingsTab, setSettingsTab] = useState('play');
  const [speed, setSpeed]             = useState(1);
  const [quality, setQuality]         = useState('auto');
  const [qualities, setQualities]     = useState([]);
  const [audioTracks, setAudioTracks] = useState([]);       // [{ id, label, lang, active }]
  const [gestureHud, setGestureHud]   = useState(null);     // { kind: 'volume' | 'brightness', value }
  const [tapFx, setTapFx]             = useState(null);

  // Subtitles
  const [subs, setSubs]               = useState([]);       // [{ id, label, lang, cues }]
  const [hlsSubs, setHlsSubs]         = useState([]);
  const [activeSub, setActiveSub]     = useState(() => pref('zord_sub_lang', appLang())); // sub id, lang code, or 'off'
  const [subSize, setSubSize]         = useState(() => pref('zord_sub_size', 'متوسط'));
  const [subColor, setSubColor]       = useState(() => pref('zord_sub_color', '#ffffff'));
  const [subBg, setSubBg]             = useState(() => (pref('zord_sub_bg', 'true') === 'false' ? 0 : Number(pref('zord_sub_bg_opacity', '0.75'))));
  const [subOffset, setSubOffset]     = useState(() => Number(pref('zord_sub_offset', '8')));   // % from the bottom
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
  const nextEp   = epCount > 0 && episode < epCount ? episode + 1 : null;
  const prevEp   = episode > 1 ? episode - 1 : null;
  const canNext = nextEp != null;
  const canPrev = prevEp != null;

  const episodeRef = useRef(episode);
  episodeRef.current = episode;

  // ── Fetch episode list (titles) ───────────────────────────────────────────
  useEffect(() => {
    if (!malId || local) { setLoadingEps(false); return; }
    setLoadingEps(true);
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
      if (!cancelled) { setEpisodeList(all); setLoadingEps(false); }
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
        setWatchedEps(merged);
      }
    }
  }, [malId, totalEpisodes, episodeList.length]);

  // Outside request (tap in the files list)
  useEffect(() => {
    if (requestedEpisode?.ep != null) changeEpisode(requestedEpisode.ep, { fromList: true });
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
    if (cached) {
      if (episodeRef.current !== ep) { URL.revokeObjectURL(cached); return; }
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
    const autoStart = () => video.play().then(() => setPlaying(true)).catch(() => {});

    let cancelled = false;
    const attachHls = (Hls) => {
      if (cancelled) return;
      if (!Hls.isSupported()) { video.src = url; autoStart(); return; }
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        setQualities([{ id: -1, label: 'Auto' }, ...data.levels.map((l, i) => ({ id: i, label: l.height ? `${l.height}p` : `Level ${i}` }))]);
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
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) setFailure({ kind: 'error', message: t('videoPlayer.streamError') });
      });
      hlsRef.current = hls;
    };
    // hls.js is fetched on demand; without MSE support it falls back to native playback.
    if (isHls) {
      loadHls().then(attachHls).catch(() => { if (!cancelled) setFailure({ kind: 'error', message: t('videoPlayer.streamError') }); });
    } else {
      video.src = url;
      autoStart();
    }

    const onMeta = () => {
      const saved = loadP(malId, episodeRef.current);
      if (saved > 5 && video.duration && saved < video.duration - 10) video.currentTime = saved;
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
    setWatchedEps(prev => {
      if (prev.includes(ep)) return prev;
      const merged = [...prev, ep];
      saveW(malId, merged);
      return merged;
    });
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
    const onPlay  = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      finishEpisode(episodeRef.current);
      if (autoPlay && canNext) setAutoNextCountdown(AUTO_NEXT_SEC);
    };
    const onVol = () => { setVolume(video.volume); setMuted(video.muted); };
    const onEnterPip = () => setPip(true);
    const onLeavePip = () => setPip(false);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('durationchange', onDuration);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    video.addEventListener('volumechange', onVol);
    video.addEventListener('enterpictureinpicture', onEnterPip);
    video.addEventListener('leavepictureinpicture', onLeavePip);
    return () => {
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('durationchange', onDuration);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('volumechange', onVol);
      video.removeEventListener('enterpictureinpicture', onEnterPip);
      video.removeEventListener('leavepictureinpicture', onLeavePip);
    };
  }, [canNext, autoPlay, finishEpisode]);

  // ── Save progress every 10 s ──────────────────────────────────────────────
  useEffect(() => {
    if (local) return;
    saveTimerRef.current = setInterval(() => {
      const video = videoRef.current;
      if (!video || !malId || video.paused) return;
      const t = video.currentTime;
      saveP(malId, episode, t);
      if (t > 5) saveContinue({ type: 'anime', malId: String(malId), title: animeTitle, genre, imageUrl: imageUrl || null, unit: 'episode', number: episode, time: Math.floor(t), duration: Math.floor(video.duration || 0), episodesTotal: epCount || totalEpisodes || undefined });
      const data = { malId, animeTitle, episodeNumber: episode, currentTime: Math.floor(t), totalEpisodes: epCount || null };
      if (historyIdRef.current) {
        base44.entities.WatchHistory.update(historyIdRef.current, data).catch(() => {});
      } else if (!creatingHistoryRef.current) {
        // Guard against a second tick creating a duplicate row while the
        // first create() for this anime is still in flight (fast episode
        // switching on a slow connection).
        creatingHistoryRef.current = true;
        base44.entities.WatchHistory.create(data)
          .then(c => { historyIdRef.current = c.id; })
          .catch(() => {})
          .finally(() => { creatingHistoryRef.current = false; });
      }
    }, SAVE_INTERVAL_MS);
    return () => clearInterval(saveTimerRef.current);
  }, [episode, malId, animeTitle, epCount, local, imageUrl, genre]);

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
    hideUiTimer.current = setTimeout(() => {
      if (!videoRef.current?.paused) setShowUi(false);
    }, 3000);
  }, []);
  useEffect(() => { touchUi(); return () => clearTimeout(hideUiTimer.current); }, [playing, touchUi]);
  const hudVisible = showUi || !playing || !!panel;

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
    if (!v) return;
    if (v.paused) v.play().catch(() => {}); else v.pause();
  }, []);
  const seek = useCallback((delta) => {
    const v = videoRef.current;
    if (v && v.duration) v.currentTime = Math.max(0, Math.min(v.duration - 0.1, v.currentTime + delta));
  }, []);
  const setVol = useCallback((val) => {
    const v = videoRef.current;
    if (!v) return;
    const x = Math.max(0, Math.min(1, val));
    v.volume = x;
    v.muted = x === 0;
  }, []);
  const toggleMute = useCallback(() => { const v = videoRef.current; if (v) v.muted = !v.muted; }, []);
  const setPlaybackSpeed = (s) => { const v = videoRef.current; if (v) v.playbackRate = s; setSpeed(s); };
  const setQualityLevel = (id) => { if (hlsRef.current) hlsRef.current.currentLevel = id; setQuality(id === -1 ? 'auto' : String(id)); };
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
  }, [malId, local, animeTitle, onEpisodeChange, resolveVideo]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const h = (e) => {
      const tag = document.activeElement?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || document.activeElement?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k === ' ' || k === 'k' || k === 'K') { e.preventDefault(); togglePlay(); }
      else if (k === 'ArrowRight') { e.preventDefault(); seek(e.shiftKey ? 30 : 10); }
      else if (k === 'ArrowLeft') { e.preventDefault(); seek(e.shiftKey ? -30 : -10); }
      else if (k === 'ArrowUp') { e.preventDefault(); setVol((videoRef.current?.volume ?? 1) + 0.1); setGestureHud({ kind: 'volume', value: Math.min(1, (videoRef.current?.volume ?? 1)) }); }
      else if (k === 'ArrowDown') { e.preventDefault(); setVol((videoRef.current?.volume ?? 1) - 0.1); setGestureHud({ kind: 'volume', value: Math.max(0, (videoRef.current?.volume ?? 0)) }); }
      else if (k === 'f' || k === 'F') toggleFull();
      else if (k === 'm' || k === 'M') toggleMute();
      else if (k === 't' || k === 'T') toggleTheater();
      else if (k === 'p' || k === 'P') togglePip();
      else if (k === 'Escape' && theater) setTheater(false);
      else return;
      touchUi();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [togglePlay, seek, setVol, toggleMute, theater, touchUi]);  

  useEffect(() => {
    if (!gestureHud) return;
    const t = setTimeout(() => setGestureHud(null), 700);
    return () => clearTimeout(t);
  }, [gestureHud]);

  // ── Touch gestures on the picture ─────────────────────────────────────────
  const gesture = useRef(null);
  const lastTap = useRef({ t: 0, side: null });
  const onSurfaceDown = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    gesture.current = {
      x: e.clientX, y: e.clientY, h: r.height,
      side: e.clientX - r.left < r.width / 2 ? 'left' : 'right',
      startVol: videoRef.current?.muted ? 0 : (videoRef.current?.volume ?? 1),
      startBright: brightness, moved: false, id: e.pointerId,
    };
  };
  const onSurfaceMove = (e) => {
    const g = gesture.current;
    if (!g || e.pointerType === 'mouse') return;
    const dy = g.y - e.clientY, dx = e.clientX - g.x;
    if (!g.moved && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.3) { g.moved = true; try { e.currentTarget.setPointerCapture(g.id); } catch { /* ignore */ } }
    if (!g.moved) return;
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
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.moved) return;
    if (Math.abs(e.clientX - g.x) > 20 || Math.abs(e.clientY - g.y) > 20) return;
    const now = Date.now();
    if (now - lastTap.current.t < 300 && lastTap.current.side === g.side) {
      seek(g.side === 'left' ? -10 : 10);
      setTapFx(g.side); setTimeout(() => setTapFx(null), 500);
      lastTap.current = { t: 0, side: null };
      return;
    }
    lastTap.current = { t: now, side: g.side };
    if (e.pointerType === 'mouse') { togglePlay(); touchUi(); return; }
    if (showUi && playing) setShowUi(false); else touchUi();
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
  const castVideo = () => { const v = videoRef.current; if (v?.remote?.prompt) v.remote.prompt().catch(() => {}); };
  const openNova = () => {
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* ignore */ }
    setTheater(false);
    videoRef.current?.pause();
    window.dispatchEvent(new Event('zord_open_nova'));
  };

  const shellClass = fullscreen
    ? 'w-screen h-screen flex flex-col'
    : theater
      ? 'border-y border-white/10'
      : 'rounded-3xl border border-white/10';

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div ref={playerRef} className={`relative bg-black overflow-hidden select-none ${shellClass}`} dir="ltr"
      style={theater && !fullscreen && theaterBox ? { width: theaterBox.width, maxWidth: 'none', marginLeft: -theaterBox.marginLeft, marginRight: -theaterBox.marginRight } : undefined}>

      {/* ── Top bar ── */}
      <div className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 ${immersive ? `absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/85 to-transparent transition-opacity ${hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}` : 'bg-black'}`}
>
        {onBack && (
          <IconBtn onTouch={touchUi} onClick={() => { if (fullscreen) toggleFull(); setTheater(false); onBack(); }} label={t('videoPlayer.back')} className="w-9 h-9 flex-shrink-0">
            <ArrowLeft size={22} />
          </IconBtn>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-white text-[15px] font-bold leading-tight truncate" dir="auto">{animeTitle}</p>
          <p className="text-white/60 text-[11.5px] truncate" dir={dir} style={{ textAlign: 'left' }}>
            {local ? t('videoPlayer.localFile') : `${epTitle ? `${epTitle} - ` : ''}${t('videoPlayer.episodeNumber', { n: episode })}`}
            {videoUrl?.sourceLabel && !local ? ` • ${videoUrl.sourceLabel}` : ''}
          </p>
        </div>
        {!local && (
          <button onClick={openNova} className="hidden sm:flex items-center gap-2 h-9 pl-1 pr-3 rounded-full text-white text-xs font-bold flex-shrink-0 hover:bg-white/5">
            <span className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: ACCENT }}><Sparkles size={13} /></span>
            <span className="hidden sm:inline">Nova</span>
          </button>
        )}
        <IconBtn onTouch={touchUi} onClick={() => setPanel(p => (p === 'settings' ? null : 'settings'))} label={t('videoPlayer.settings')} active={panel === 'settings'} className="w-9 h-9 flex-shrink-0">
          <Settings size={19} />
        </IconBtn>
        <IconBtn onTouch={touchUi} onClick={castVideo} label={t('videoPlayer.castToTv')} className="w-9 h-9 flex-shrink-0 hidden sm:flex">
          <Monitor size={19} />
        </IconBtn>
      </div>

      {/* ── Picture ── */}
      <div className={`relative bg-black ${immersive ? 'flex-1' : theater ? 'w-full' : 'aspect-video mx-1.5 sm:mx-2 rounded-2xl overflow-hidden'}`}
        style={theater && !immersive ? { height: 'min(78vh, 56.25vw)' } : undefined}
        onMouseMove={touchUi}>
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
                {onOpenSource && (
                  <button onClick={() => onOpenSource(episode)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-2xl text-white text-xs font-black mt-1 active:scale-95 transition-transform"
                    style={{ background: `linear-gradient(135deg, #ff4057, #b30d29)`, boxShadow: '0 10px 24px -12px rgba(220,20,60,.9)' }}>
                    <Play size={13} fill="currentColor" /> {lang === 'en' ? 'Watch in app (Anime4up)' : 'مشاهدة داخل التطبيق (Anime4up)'}
                  </button>
                )}
                {officialUrl && (
                  <a href={officialUrl} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-white/80 text-[11px] font-bold mt-1 bg-white/10 border border-white/10">
                    <ExternalLink size={13} /> {t('videoPlayer.watchOnOfficial', { platform: officialLabel || t('videoPlayer.officialPlatform') })}
                  </a>
                )}
                {!onOpenSource && !officialUrl && onNotify && (
                  <button onClick={() => onNotify(episode)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold mt-1" style={{ background: ACCENT }}>
                    <Bell size={13} /> {t('videoPlayer.notifyMe')}
                  </button>
                )}
                {trailer?.site === 'youtube' && trailer?.id && (
                  <button onClick={() => setShowTrailer(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold mt-1" style={{ background: 'rgba(255,255,255,0.12)' }}>
                    <Play size={13} fill="currentColor" /> {t('videoPlayer.watchOfficialTrailer')}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <style>{`.zord-vp video::cue{font-size:${subPx}px;color:${/^#[0-9a-f]{3,8}$/i.test(subColor) ? subColor : '#fff'};background:rgba(0,0,0,${subBg});font-family:Cairo,'Noto Naskh Arabic',sans-serif}`}</style>
        <div className="zord-vp absolute inset-0">
          <video
            ref={videoRef}
            className="absolute inset-0 w-full h-full object-contain"
            style={{ filter: brightness !== 1 ? `brightness(${brightness})` : undefined }}
            playsInline
            preload="metadata"
          />
        </div>

        {/* Gesture / tap surface (sits above the video, below the controls) */}
        {!loadingVideo && !failure && (
          <div className="absolute inset-0 z-[5] touch-none"
            onPointerDown={onSurfaceDown} onPointerMove={onSurfaceMove} onPointerUp={onSurfaceUp}
            onPointerCancel={() => { gesture.current = null; }} />
        )}

        {showTrailer && trailer?.id && (
          <div className="absolute inset-0 z-20 bg-black">
            <iframe title={t('videoPlayer.officialTrailer')} src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
              className="w-full h-full" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
              sandbox="allow-scripts allow-same-origin allow-presentation" />
            <button onClick={() => setShowTrailer(false)} aria-label={t('videoPlayer.close')} className="absolute top-2 left-2 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center"><X size={15} /></button>
          </div>
        )}

        {/* Custom subtitles */}
        {cuesNow.length > 0 && (
          <div className="absolute inset-x-0 z-[6] flex flex-col items-center gap-1 px-4 pointer-events-none"
            style={{ bottom: `${subOffset + (hudVisible && immersive ? 12 : 0)}%` }}>
            {cuesNow.map((c, i) => (
              <span key={`${c.start}-${i}`} dir="auto" className="whitespace-pre-line text-center leading-snug rounded-md px-2 py-0.5 max-w-[92%]"
                style={{
                  fontSize: `${fullscreen || theater ? subPx * 1.25 : subPx}px`,
                  color: subColor, background: `rgba(0,0,0,${subBg})`,
                  fontFamily: "Cairo,'Noto Naskh Arabic',sans-serif", fontWeight: 600,
                  textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.9)', unicodeBidi: 'plaintext',
                }}>
                {c.text}
              </span>
            ))}
          </div>
        )}

        {/* Double-tap / gesture feedback */}
        <AnimatePresence>
          {tapFx && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className={`absolute top-1/2 -translate-y-1/2 z-20 ${tapFx === 'left' ? 'left-6' : 'right-6'} w-16 h-16 rounded-full bg-white/15 backdrop-blur flex items-center justify-center text-white text-xs font-black pointer-events-none`}>
              {tapFx === 'left' ? '-10' : '+10'}
            </motion.div>
          )}
          {gestureHud && (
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
            className="absolute right-4 z-20 flex items-center gap-1.5 h-10 px-4 rounded-xl bg-black/75 border border-white/25 text-white text-xs font-black backdrop-blur hover:bg-black/90"
            style={{ bottom: immersive ? '22%' : '14%' }} dir={dir}>
            <SkipForward size={14} /> {showSkipOutro ? t('videoPlayer.skipOutro') : t('videoPlayer.skipIntroWithSeconds', { n: skipAmount })}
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
      <div className={`px-3 sm:px-5 pt-3 pb-3 ${immersive ? `absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/90 to-transparent transition-opacity ${hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}` : 'bg-black'}`}
>
        {/* progress */}
        <div className="h-6 flex items-center cursor-pointer touch-none group mb-1" onPointerDown={onBarDown} role="slider" aria-label={t('videoPlayer.progress')}
          aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(currentTime)}>
          <div className="relative w-full h-1.5 rounded-full bg-white/15">
            <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${bufferedPct}%` }} />
            <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${progress}%`, background: ACCENT }} />
            <div className="absolute top-1/2 w-4 h-4 -mt-2 -ml-2 rounded-full bg-white shadow-lg" style={{ left: `${progress}%`, boxShadow: `0 0 0 4px ${ACCENT}` }} />
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-3">
          <IconBtn onTouch={touchUi} onClick={togglePlay} label={playing ? t('videoPlayer.pause') : t('videoPlayer.play')} className="w-9 h-10 flex-shrink-0">
            {playing ? <Pause size={28} fill={ACCENT} style={{ color: ACCENT }} /> : <Play size={28} fill={ACCENT} style={{ color: ACCENT }} />}
          </IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(-30)} label={t('videoPlayer.seekBack30')} className="flex-shrink-0 hidden sm:flex"><SeekIcon n={30} /></IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(-10)} label={t('videoPlayer.seekBack10')} className="flex-shrink-0"><SeekIcon n={10} /></IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(10)} label={t('videoPlayer.seekFwd10')} className="flex-shrink-0"><SeekIcon fwd n={10} /></IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(30)} label={t('videoPlayer.seekFwd30')} className="flex-shrink-0 hidden sm:flex"><SeekIcon fwd n={30} /></IconBtn>
          <span className="text-white text-[11px] sm:text-sm font-semibold tabular-nums flex-shrink-0 ml-1" dir="ltr">{fmt(currentTime)} / {fmt(duration)}</span>

          <div className="flex-1" />

          <div className="hidden md:flex items-center gap-2 flex-shrink-0">
            <IconBtn onTouch={touchUi} onClick={toggleMute} label={t('videoPlayer.volume')}>
              {muted || volume === 0 ? <VolumeX size={21} style={{ color: ACCENT }} /> : <Volume2 size={21} style={{ color: ACCENT }} />}
            </IconBtn>
            <input type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume}
              onChange={e => setVol(parseFloat(e.target.value))} aria-label={t('videoPlayer.volumeLevel')}
              className="w-20 h-1.5 cursor-pointer" style={{ accentColor: ACCENT }} />
          </div>
          <IconBtn onTouch={touchUi} onClick={toggleMute} label={t('videoPlayer.volume')} className="md:hidden flex-shrink-0 w-8 h-8">
            {muted || volume === 0 ? <VolumeX size={20} style={{ color: ACCENT }} /> : <Volume2 size={20} style={{ color: ACCENT }} />}
          </IconBtn>
          <button onClick={(e) => { e.stopPropagation(); setSettingsTab('play'); setPanel('settings'); touchUi(); }}
            className="h-8 px-1.5 rounded-lg text-white/90 text-[11px] font-black tabular-nums hover:bg-white/10 flex-shrink-0" aria-label={t('videoPlayer.playbackSpeed')}>{speed}x</button>
          {(subs.length > 0 || hlsSubs.length > 0) && (
            <IconBtn onTouch={touchUi} onClick={() => { setSettingsTab('subs'); setPanel('settings'); }} label={t('videoPlayer.subtitles')} className="w-8 h-8 flex-shrink-0 hidden sm:flex">
              <Captions size={19} style={{ color: currentSub || hlsSubs.length ? ACCENT : undefined }} />
            </IconBtn>
          )}
          {pipSupported && (
            <IconBtn onTouch={touchUi} onClick={togglePip} label={t('videoPlayer.pip')} active={pip} className="w-8 h-8 flex-shrink-0 hidden sm:flex">
              <PictureInPicture2 size={19} />
            </IconBtn>
          )}
          {!fullscreen && (
            <IconBtn onTouch={touchUi} onClick={toggleTheater} label={t('videoPlayer.theaterMode')} active={theater} className="w-8 h-8 flex-shrink-0 hidden md:flex">
              <RectangleHorizontal size={19} />
            </IconBtn>
          )}
          <IconBtn onTouch={touchUi} onClick={toggleFull} label={t('videoPlayer.fullscreen')} className="w-8 h-8 flex-shrink-0">
            {fullscreen ? <Minimize size={21} /> : <Maximize size={21} />}
          </IconBtn>
        </div>

        {/* episode strip */}
        {!local && (
          <div className="flex items-center justify-between gap-2 mt-2.5" dir={dir}>
            <button onClick={() => canPrev && changeEpisode(prevEp)} disabled={!canPrev}
              className="flex items-center gap-1 px-3 h-8 rounded-full bg-white/10 border border-white/10 text-white/85 text-[11px] font-bold disabled:opacity-30">
              <ChevronRight size={14} /> {t('videoPlayer.previous')}
            </button>
            <button onClick={() => {
              setPanel(null);
              document.getElementById('zord-episode-page')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }} className="flex items-center gap-1.5 px-3 h-8 rounded-full bg-white/10 border border-white/10 text-white/85 text-[11px] font-bold">
              <List size={13} /> {epCount ? t('videoPlayer.episodesWithCount', { cur: episode, total: epCount }) : t('videoPlayer.episodesList')}
            </button>
            <button onClick={() => setAutoPlay(!autoPlay)} title={t('videoPlayer.autoPlayToggleTitle')}
              className={`hidden sm:flex items-center gap-1 px-3 h-8 rounded-full border text-[11px] font-bold ${autoPlay ? 'text-white border-transparent' : 'bg-white/10 border-white/10 text-white/60'}`}
              style={autoPlay ? { background: `${ACCENT}cc` } : {}}>
              <Repeat size={12} /> {t('videoPlayer.autoLabel')}
            </button>
            <button onClick={() => canNext && changeEpisode(nextEp)} disabled={!canNext}
              className="flex items-center gap-1 px-3 h-8 rounded-full text-white text-[11px] font-bold disabled:opacity-30" style={{ background: ACCENT }}>
              {t('videoPlayer.next')} <ChevronLeft size={14} />
            </button>
          </div>
        )}
      </div>

      {/* ── Settings panel ── */}
      <AnimatePresence>
        {panel === 'settings' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
            className={`${immersive ? 'absolute right-3 top-16 z-40 w-[min(360px,92vw)] max-h-[75vh] overflow-y-auto rounded-2xl border border-white/10' : 'border-t border-white/10'} bg-[#0d0b14] px-4 py-4`} dir={dir}
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-white text-sm font-black">{t('videoPlayer.playerSettings')}</p>
              <button onClick={() => setPanel(null)} className="text-white/50 hover:text-white" aria-label={t('videoPlayer.close')}><X size={15} /></button>
            </div>
            <div className="flex gap-1 mb-4 bg-white/5 rounded-xl p-1">
              {[['play', t('videoPlayer.tabPlay'), FastForward], ['subs', t('videoPlayer.tabSubs'), Subtitles], ['audio', t('videoPlayer.tabAudio'), Volume2], ...(local ? [] : [['source', t('videoPlayer.tabSource'), FolderOpen]])].map(([k, l, I]) => (
                <button key={k} onClick={() => setSettingsTab(k)}
                  className={`flex-1 flex items-center justify-center gap-1 h-8 rounded-lg text-[11px] font-bold ${settingsTab === k ? 'text-white' : 'text-white/50'}`}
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
<div className="pt-3 border-t border-white/10">
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">{t('videoPlayer.keyboardShortcuts')}</p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
                    {[['Space', t('videoPlayer.shortcutPlayPause')], ['← →', t('videoPlayer.shortcutSeek10')], ['Shift + ← →', t('videoPlayer.shortcutSeek30')], ['↑ ↓', t('videoPlayer.volume')], ['F', t('videoPlayer.fullscreen')], ['M', t('videoPlayer.shortcutMute')], ['T', t('videoPlayer.theaterMode')], ['P', t('videoPlayer.pip')]].map(([k, l]) => (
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

      {/* ── Episode page — always open, never a closable popup ── */}
      {!local && (loadingEps || epCount > 0) && (
        <section id="zord-episode-page"
          className={`${immersive ? 'absolute inset-x-0 bottom-0 z-40 max-h-[45vh] overflow-y-auto border-t border-white/10 bg-black/95' : 'border-t border-white/10 bg-black/35'} scroll-mt-24`}
          dir={dir}>
          <div className="px-4 py-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-black text-white">{t('videoPlayer.episodesList')}</p>
                <p className="truncate text-[10px] text-white/45">{animeTitle}</p>
              </div>
              <span className="flex-shrink-0 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-black tabular-nums text-white/65">
                {loadingEps ? t('videoPlayer.loadingEllipsis') : `${episode} / ${epCount}`}
              </span>
            </div>
            <EpisodeGrid
              episodeList={episodeList}
              totalEpisodes={epCount}
              currentEpisode={episode}
              watchedEps={watchedEps}
              loadingEps={loadingEps}
              malId={malId}
              onSelect={(ep) => changeEpisode(ep, { fromList: true })}
              onMarkAllWatched={ids => {
                setWatchedEps(prev => {
                  const merged = [...new Set([...prev, ...ids])];
                  saveW(malId, merged);
                  return merged;
                });
              }}
            />
          </div>
        </section>
      )}
    </div>
  );
}
