/**
 * VideoPlayer — Nova Engine v4 (purple identity).
 *
 * Plays ONLY user-provided media: files from the user's own folder / Google
 * Drive (via the media index), direct links the user attached, or a file
 * opened from "ملفاتي". No third-party embeds.
 *
 * Controls: play/pause, ±10s / ±30s, speed 0.5–2x, Picture-in-Picture,
 * fullscreen, theater mode, skip intro / outro, auto-play next (5 s countdown),
 * audio-track switcher, external subtitles (.srt .vtt .ass) with size / colour /
 * background / position / sync-delay settings, keyboard shortcuts and touch
 * gestures (double-tap seek, vertical swipe: left = brightness, right = volume).
 * Reaching 90 % marks the episode finished and rotates the offline window.
 */
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Hls from 'hls.js';
import { base44 } from '@/api/base44Client';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Settings, Monitor, Play, Pause, RotateCcw,
  Volume2, VolumeX, Maximize, Minimize, RefreshCw, AlertCircle,
  ChevronLeft, ChevronRight, List, X, Sparkles, PictureInPicture2,
  RectangleHorizontal, SkipForward, FastForward, Sun, Subtitles, Captions,
  FolderOpen, CloudOff, Repeat,
} from 'lucide-react';
import { addToActivityLog } from '../pages/ActivityLog';
import { getSection } from '../lib/storage';
import EpisodeGrid from './EpisodeGrid';
import { saveContinue } from '../lib/continueStore';
import { parseSubtitles, activeCues, guessLangFromText } from '../lib/media/subtitleCues';
import { openVideo } from '../lib/media/playable';
import { completeItem, startItem } from '../lib/media/slidingWindow';
import { getCurrent } from '../lib/media/progress';

// ── Constants ────────────────────────────────────────────────────────────────
const SAVE_INTERVAL_MS = 10_000;
const AUTO_NEXT_SEC    = 5;
const COMPLETE_PCT     = 0.9;
const SPEEDS = [0.5, 1, 1.25, 1.5, 2];
const SUB_SIZES = { 'صغير': 16, 'متوسط': 22, 'كبير': 28, 'كبير جداً': 34 };
const SUB_COLORS = ['#ffffff', '#ffe14d', '#39ff14', '#7dd3fc', '#f0abfc'];
const ACCENT = '#7c3aed';

// ── Local storage helpers ────────────────────────────────────────────────────
const wKey  = id => `zord_watched_${id}`;
const loadW = id => { try { return JSON.parse(localStorage.getItem(wKey(id)) || '[]'); } catch { return []; } };
const saveW = (id, arr) => { try { localStorage.setItem(wKey(id), JSON.stringify(arr)); } catch { /* full */ } };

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
  malId, animeTitle, totalEpisodes, onBack, imageUrl, local, onWatchOfficial,
  mediaIndex = null,          // episode index from the user's own folder / Drive / links
  requestedEpisode = null,    // { ep, n } — open this episode (n changes on every request)
  onEpisodeChange,
}) {
  const videoRef     = useRef(null);
  const hlsRef       = useRef(null);
  const playerRef    = useRef(null);
  const saveTimerRef = useRef(null);
  const hideUiTimer  = useRef(null);
  const historyIdRef = useRef(null);
  const revokeRef    = useRef(null);
  const completedRef = useRef(new Set());

  // Episodes
  const [episode, setEpisode]         = useState(() => (mediaIndex ? getCurrent('anime', String(malId)) : 1));
  const [episodeList, setEpisodeList] = useState([]);
  const [loadingEps, setLoadingEps]   = useState(!!malId);
  const [watchedEps, setWatchedEps]   = useState(() => loadW(malId));

  // Source
  const [videoUrl, setVideoUrl]         = useState(null);   // { url, sourceLabel, offline? }
  const [loadingVideo, setLoadingVideo] = useState(true);
  const [failure, setFailure]           = useState(null);   // null | { kind: 'none' | 'permission' | 'error', message }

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
  const [activeSub, setActiveSub]     = useState(() => pref('zord_sub_lang', 'ar')); // sub id, lang code, or 'off'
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
  const indexed = useMemo(() => new Map((mediaIndex?.entries || []).map(e => [e.num, e])), [mediaIndex]);
  const indexMax = mediaIndex?.entries?.length ? Math.max(...mediaIndex.entries.map(e => e.num)) : 0;
  const epCount  = Math.max(episodeList.length, totalEpisodes || 0, indexMax);
  const nextEp   = useMemo(() => {
    const fromIndex = mediaIndex?.entries?.find(e => e.num > episode)?.num;
    return fromIndex ?? (epCount > 0 && episode < epCount ? Math.floor(episode) + 1 : null);
  }, [mediaIndex, episode, epCount]);
  const prevEp   = useMemo(() => {
    const list = (mediaIndex?.entries || []).filter(e => e.num < episode);
    return list.length ? list[list.length - 1].num : (episode > 1 ? Math.ceil(episode) - 1 : null);
  }, [mediaIndex, episode]);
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
          if (!mediaIndex && !userPickedRef.current) setEpisode(results[0].episodeNumber || 1);
        }
      }).catch(() => {});
  }, [malId]); // eslint-disable-line react-hooks/exhaustive-deps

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
  }, [requestedEpisode?.n]); // eslint-disable-line react-hooks/exhaustive-deps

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
      setVideoUrl({ url: local.url, sourceLabel: 'ملف من جهازك' });
      setLoadingVideo(false);
      return;
    }

    // 1) The user's own indexed file (offline copy first, else straight from the source)
    const entry = indexed.get(ep);
    if (entry && mediaIndex) {
      try {
        const v = await openVideo(mediaIndex, entry, interactive);
        if (episodeRef.current !== ep) { v.revoke(); return; }
        revokeRef.current = v.revoke;
        v.subs.forEach(s => addSubText(s.text, s.name, s.lang));
        setVideoUrl({ url: v.url, sourceLabel: v.offline ? 'محفوظة على الجهاز' : mediaIndex.sourceLabel, offline: v.offline });
        setLoadingVideo(false);
        return;
      } catch (e) {
        if (['PermissionNeeded', 'SourceOffline', 'DriveAuthNeeded'].includes(e?.name)) {
          setFailure({ kind: 'permission', message: e.message });
          setLoadingVideo(false);
          return;
        }
        // fall through to a saved direct link
      }
    }

    // 2) A direct link the user attached to this episode
    const savedSubs = loadSubsCfg(malId, ep);
    setSubDraft({ ar: savedSubs.find(t => t.lang === 'ar')?.url || '', en: savedSubs.find(t => t.lang === 'en')?.url || '' });
    savedSubs.forEach(t => fetch(t.url).then(r => r.text()).then(txt => addSubText(txt, t.url.split('/').pop() || `${t.lang}.vtt`, t.lang)).catch(() => {}));
    const savedDirect = pref(directKey(malId, ep), '');
    setDirectUrl(savedDirect);
    if (savedDirect) {
      setVideoUrl({ url: savedDirect, sourceLabel: 'رابط مباشر' });
      setLoadingVideo(false);
      return;
    }

    setFailure({ kind: 'none' });
    setLoadingVideo(false);
  }, [malId, local, indexed, mediaIndex, addSubText]);

  // Re-resolve only when the file behind THIS episode changes — a background
  // rescan of the folder must never restart a video that is playing.
  const entrySig = indexed.get(episode)?.name || '';
  useEffect(() => {
    if (episode) resolveVideo(episode, false);
  }, [episode, malId, local?.url, entrySig]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the index arrives after mount, open the current item N (unless the
  // user already picked an episode).
  const userPickedRef = useRef(!!requestedEpisode);
  useEffect(() => {
    if (!mediaIndex || userPickedRef.current || local) return;
    const n = getCurrent('anime', String(malId));
    if (indexed.has(n) && n !== episodeRef.current) setEpisode(n);
  }, [mediaIndex?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (revokeRef.current) revokeRef.current(); }, []);

  // ── Attach the source to <video> (HLS or plain) ───────────────────────────
  useEffect(() => {
    if (!videoUrl) return;
    const video = videoRef.current;
    if (!video) return;
    if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }

    const url = videoUrl.url;
    const isHls = /\.m3u8(\?|$)/i.test(url);
    const autoStart = () => video.play().then(() => setPlaying(true)).catch(() => {});

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        setQualities([{ id: -1, label: 'Auto' }, ...data.levels.map((l, i) => ({ id: i, label: l.height ? `${l.height}p` : `Level ${i}` }))]);
        const subsList = (data.subtitleTracks || hls.subtitleTracks || []).map((t, i) => ({ id: `hls:${i}`, idx: i, lang: String(t.lang || '').toLowerCase(), label: t.name || t.lang || `ترجمة ${i + 1}` }));
        setHlsSubs(subsList);
        const wanted = pref('zord_sub_lang', 'ar');
        if (wanted !== 'off' && subsList.length) {
          let s = subsList.find(x => x.lang.startsWith(wanted)) || subsList.find(x => x.lang.startsWith('en'));
          if (s) { hls.subtitleTrack = s.idx; hls.subtitleDisplay = true; }
        }
        autoStart();
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        setAudioTracks((hls.audioTracks || []).map((t, i) => ({ id: i, label: t.name || t.lang || `صوت ${i + 1}`, lang: t.lang, active: i === hls.audioTrack })));
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) setFailure({ kind: 'error', message: 'تعذّر تشغيل هذا البث' });
      });
      hlsRef.current = hls;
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
        for (let i = 0; i < at.length; i++) list.push({ id: i, label: at[i].label || at[i].language || `صوت ${i + 1}`, lang: at[i].language, active: at[i].enabled });
        setAudioTracks(list);
      }
    };
    video.addEventListener('loadedmetadata', onMeta, { once: true });
    return () => {
      video.removeEventListener('loadedmetadata', onMeta);
      if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
    };
  }, [videoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Completion (≥ 90 %): mark watched + rotate the offline window ─────────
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
    markWatched(ep);
    completeItem('anime', String(malId), ep).catch(() => {});
  }, [malId, local, markWatched]);

  // ── <video> events ────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onTime = () => {
      setCurrentTime(video.currentTime);
      if (video.duration > 0 && video.currentTime / video.duration >= COMPLETE_PCT) finishEpisode(episodeRef.current);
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
      if (t > 5) saveContinue({ type: 'anime', malId: String(malId), title: animeTitle, imageUrl: imageUrl || null, unit: 'episode', number: episode, time: Math.floor(t), duration: Math.floor(video.duration || 0) });
      const data = { malId, animeTitle, episodeNumber: episode, currentTime: Math.floor(t), totalEpisodes: epCount || null };
      if (historyIdRef.current) base44.entities.WatchHistory.update(historyIdRef.current, data).catch(() => {});
      else base44.entities.WatchHistory.create(data).then(c => { historyIdRef.current = c.id; }).catch(() => {});
    }, SAVE_INTERVAL_MS);
    return () => clearInterval(saveTimerRef.current);
  }, [episode, malId, animeTitle, epCount, local, imageUrl]);

  // ── Auto-next countdown ───────────────────────────────────────────────────
  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) { setAutoNextCountdown(null); if (nextEp != null) changeEpisode(nextEp); return; }
    const t = setTimeout(() => setAutoNextCountdown(c => (c == null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [autoNextCountdown]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const onChange = () => setFullscreen(document.fullscreenElement === playerRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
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
    return subs.find(s => s.id === activeSub) || subs.find(s => s.lang === activeSub) || (activeSub === 'ar' ? subs.find(s => s.lang === 'en') : null) || null;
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
    if (ep === prev && !opts.fromList) return;
    setEpisode(ep);
    onEpisodeChange?.(ep);
    if (malId && !local) {
      // Opening an item at or after the current one re-centres the offline window;
      // older items just stream on demand and are never stored.
      if (ep >= getCurrent('anime', String(malId))) startItem('anime', String(malId), ep).catch(() => {});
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
  }, [togglePlay, seek, setVol, toggleMute, theater, touchUi]); // eslint-disable-line react-hooks/exhaustive-deps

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
          <IconBtn onTouch={touchUi} onClick={() => { if (fullscreen) toggleFull(); setTheater(false); onBack(); }} label="رجوع" className="w-9 h-9 flex-shrink-0">
            <ArrowLeft size={22} />
          </IconBtn>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-white text-[15px] font-bold leading-tight truncate" dir="auto">{animeTitle}</p>
          <p className="text-white/60 text-[11.5px] truncate" dir="rtl" style={{ textAlign: 'left' }}>
            {local ? 'ملف من جهازك' : `${epTitle ? `${epTitle} - ` : ''}الحلقة ${episode}`}
            {videoUrl?.sourceLabel && !local ? ` • ${videoUrl.sourceLabel}` : ''}
          </p>
        </div>
        {!local && (
          <button onClick={openNova} className="flex items-center gap-2 h-9 pl-1 pr-3 rounded-full text-white text-xs font-bold flex-shrink-0 hover:bg-white/5">
            <span className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: ACCENT }}><Sparkles size={13} /></span>
            <span className="hidden sm:inline">Nova</span>
          </button>
        )}
        <IconBtn onTouch={touchUi} onClick={() => setPanel(p => (p === 'settings' ? null : 'settings'))} label="الإعدادات" active={panel === 'settings'} className="w-9 h-9 flex-shrink-0">
          <Settings size={19} />
        </IconBtn>
        <IconBtn onTouch={touchUi} onClick={castVideo} label="العرض على التلفاز" className="w-9 h-9 flex-shrink-0 hidden sm:flex">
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
            <p className="text-white/50 text-xs" dir="rtl">جاري تحميل الحلقة...</p>
          </div>
        )}

        {failure && !loadingVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-10 gap-3 px-6 text-center" dir="rtl">
            <span className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: `${ACCENT}1f` }}>
              {failure.kind === 'permission' ? <FolderOpen size={28} style={{ color: ACCENT }} /> : failure.kind === 'error' ? <CloudOff size={28} style={{ color: ACCENT }} /> : <AlertCircle size={30} style={{ color: ACCENT }} />}
            </span>
            {failure.kind === 'permission' ? (
              <>
                <p className="text-white/85 text-sm font-bold">{failure.message}</p>
                <button onClick={() => resolveVideo(episode, true)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold" style={{ background: ACCENT }}>
                  <FolderOpen size={13} /> السماح بالوصول وتشغيل
                </button>
              </>
            ) : (
              <>
                <p className="text-white/85 text-sm font-bold">{failure.kind === 'error' ? failure.message : 'لا يوجد ملف لهذه الحلقة بعد'}</p>
                <p className="text-white/45 text-xs max-w-xs">My Zord لا يستضيف أي حلقات. اربط مجلد الحلقات من جهازك أو من Google Drive في قسم «ملفاتي» أسفل المشغل، أو أضف رابطاً مباشراً، أو شاهدها على المنصات الرسمية.</p>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                  {onWatchOfficial && (
                    <button onClick={onWatchOfficial} className="px-4 py-2 rounded-xl text-white text-xs font-bold bg-red-600 hover:bg-red-700">المنصات الرسمية</button>
                  )}
                  <button onClick={() => resolveVideo(episode, false)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold" style={{ background: ACCENT }}>
                    <RefreshCw size={12} /> إعادة المحاولة
                  </button>
                  {!local && <button onClick={() => { setSettingsTab('source'); setPanel('settings'); }} className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold">إضافة رابط</button>}
                </div>
              </>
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
          <button onClick={(e) => { e.stopPropagation(); togglePlay(); }} aria-label="تشغيل"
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
            style={{ bottom: immersive ? '22%' : '14%' }} dir="rtl">
            <SkipForward size={14} /> {showSkipOutro ? 'تخطي النهاية' : `تخطي المقدمة (+${skipAmount}ث)`}
          </button>
        )}

        {/* Auto-next countdown */}
        <AnimatePresence>
          {autoNextCountdown !== null && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 flex items-center justify-center bg-black/70" dir="rtl">
              <div className="flex flex-col items-center gap-3 text-center px-6">
                <div className="relative w-20 h-20">
                  <svg viewBox="0 0 36 36" className="w-20 h-20 -rotate-90">
                    <circle cx="18" cy="18" r="16" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="2.5" />
                    <circle cx="18" cy="18" r="16" fill="none" stroke={ACCENT} strokeWidth="2.5" strokeLinecap="round"
                      strokeDasharray={`${(autoNextCountdown / AUTO_NEXT_SEC) * 100.5} 100.5`} style={{ transition: 'stroke-dasharray 1s linear' }} />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-white text-2xl font-black">{autoNextCountdown}</span>
                </div>
                <p className="text-white text-sm font-bold">الحلقة {nextEp} تبدأ تلقائياً</p>
                <div className="flex gap-2">
                  <button onClick={() => setAutoNextCountdown(null)} className="px-4 h-9 rounded-xl bg-white/10 text-white text-xs font-bold">إلغاء</button>
                  <button onClick={() => { setAutoNextCountdown(null); if (nextEp != null) changeEpisode(nextEp); }} className="px-4 h-9 rounded-xl text-white text-xs font-bold" style={{ background: ACCENT }}>شغّل الآن</button>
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
        <div className="h-6 flex items-center cursor-pointer touch-none group mb-1" onPointerDown={onBarDown} role="slider" aria-label="التقدم"
          aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(currentTime)}>
          <div className="relative w-full h-1.5 rounded-full bg-white/15">
            <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${bufferedPct}%` }} />
            <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${progress}%`, background: ACCENT }} />
            <div className="absolute top-1/2 w-4 h-4 -mt-2 -ml-2 rounded-full bg-white shadow-lg" style={{ left: `${progress}%`, boxShadow: `0 0 0 4px ${ACCENT}` }} />
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-3">
          <IconBtn onTouch={touchUi} onClick={togglePlay} label={playing ? 'إيقاف مؤقت' : 'تشغيل'} className="w-9 h-10 flex-shrink-0">
            {playing ? <Pause size={28} fill={ACCENT} style={{ color: ACCENT }} /> : <Play size={28} fill={ACCENT} style={{ color: ACCENT }} />}
          </IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(-30)} label="رجوع 30 ثانية" className="flex-shrink-0 hidden sm:flex"><SeekIcon n={30} /></IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(-10)} label="رجوع 10 ثوانٍ" className="flex-shrink-0"><SeekIcon n={10} /></IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(10)} label="تقديم 10 ثوانٍ" className="flex-shrink-0"><SeekIcon fwd n={10} /></IconBtn>
          <IconBtn onTouch={touchUi} onClick={() => seek(30)} label="تقديم 30 ثانية" className="flex-shrink-0 hidden sm:flex"><SeekIcon fwd n={30} /></IconBtn>
          <span className="text-white text-[11px] sm:text-sm font-semibold tabular-nums flex-shrink-0 ml-1" dir="ltr">{fmt(currentTime)} / {fmt(duration)}</span>

          <div className="flex-1" />

          <div className="hidden md:flex items-center gap-2 flex-shrink-0">
            <IconBtn onTouch={touchUi} onClick={toggleMute} label="الصوت">
              {muted || volume === 0 ? <VolumeX size={21} style={{ color: ACCENT }} /> : <Volume2 size={21} style={{ color: ACCENT }} />}
            </IconBtn>
            <input type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume}
              onChange={e => setVol(parseFloat(e.target.value))} aria-label="مستوى الصوت"
              className="w-20 h-1.5 cursor-pointer" style={{ accentColor: ACCENT }} />
          </div>
          <IconBtn onTouch={touchUi} onClick={toggleMute} label="الصوت" className="md:hidden flex-shrink-0 w-8 h-8">
            {muted || volume === 0 ? <VolumeX size={20} style={{ color: ACCENT }} /> : <Volume2 size={20} style={{ color: ACCENT }} />}
          </IconBtn>
          <button onClick={(e) => { e.stopPropagation(); setSettingsTab('play'); setPanel('settings'); touchUi(); }}
            className="h-8 px-1.5 rounded-lg text-white/90 text-[11px] font-black tabular-nums hover:bg-white/10 flex-shrink-0" aria-label="سرعة التشغيل">{speed}x</button>
          {(subs.length > 0 || hlsSubs.length > 0) && (
            <IconBtn onTouch={touchUi} onClick={() => { setSettingsTab('subs'); setPanel('settings'); }} label="الترجمة" className="w-8 h-8 flex-shrink-0 hidden sm:flex">
              <Captions size={19} style={{ color: currentSub || hlsSubs.length ? ACCENT : undefined }} />
            </IconBtn>
          )}
          {pipSupported && (
            <IconBtn onTouch={touchUi} onClick={togglePip} label="صورة داخل صورة" active={pip} className="w-8 h-8 flex-shrink-0 hidden sm:flex">
              <PictureInPicture2 size={19} />
            </IconBtn>
          )}
          {!fullscreen && (
            <IconBtn onTouch={touchUi} onClick={toggleTheater} label="وضع المسرح" active={theater} className="w-8 h-8 flex-shrink-0 hidden md:flex">
              <RectangleHorizontal size={19} />
            </IconBtn>
          )}
          <IconBtn onTouch={touchUi} onClick={toggleFull} label="ملء الشاشة" className="w-8 h-8 flex-shrink-0">
            {fullscreen ? <Minimize size={21} /> : <Maximize size={21} />}
          </IconBtn>
        </div>

        {/* episode strip */}
        {!local && (
          <div className="flex items-center justify-between gap-2 mt-2.5" dir="rtl">
            <button onClick={() => canPrev && changeEpisode(prevEp)} disabled={!canPrev}
              className="flex items-center gap-1 px-3 h-8 rounded-full bg-white/10 border border-white/10 text-white/85 text-[11px] font-bold disabled:opacity-30">
              <ChevronRight size={14} /> السابقة
            </button>
            <button onClick={() => setPanel(p => (p === 'episodes' ? null : 'episodes'))} className="flex items-center gap-1.5 px-3 h-8 rounded-full bg-white/10 border border-white/10 text-white/85 text-[11px] font-bold">
              <List size={13} /> الحلقات {epCount ? `(${episode}/${epCount})` : ''}
            </button>
            <button onClick={() => setAutoPlay(!autoPlay)} title="التشغيل التلقائي للحلقة التالية"
              className={`hidden sm:flex items-center gap-1 px-3 h-8 rounded-full border text-[11px] font-bold ${autoPlay ? 'text-white border-transparent' : 'bg-white/10 border-white/10 text-white/60'}`}
              style={autoPlay ? { background: `${ACCENT}cc` } : {}}>
              <Repeat size={12} /> تلقائي
            </button>
            <button onClick={() => canNext && changeEpisode(nextEp)} disabled={!canNext}
              className="flex items-center gap-1 px-3 h-8 rounded-full text-white text-[11px] font-bold disabled:opacity-30" style={{ background: ACCENT }}>
              التالية <ChevronLeft size={14} />
            </button>
          </div>
        )}
      </div>

      {/* ── Settings panel ── */}
      <AnimatePresence>
        {panel === 'settings' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
            className={`${immersive ? 'absolute right-3 top-16 z-40 w-[min(360px,92vw)] max-h-[75vh] overflow-y-auto rounded-2xl border border-white/10' : 'border-t border-white/10'} bg-[#0d0b14] px-4 py-4`} dir="rtl"
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-white text-sm font-black">إعدادات المشغل</p>
              <button onClick={() => setPanel(null)} className="text-white/50 hover:text-white" aria-label="إغلاق"><X size={15} /></button>
            </div>
            <div className="flex gap-1 mb-4 bg-white/5 rounded-xl p-1">
              {[['play', 'التشغيل', FastForward], ['subs', 'الترجمة', Subtitles], ['audio', 'الصوت', Volume2], ...(local ? [] : [['source', 'المصدر', FolderOpen]])].map(([k, l, I]) => (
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
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">السرعة</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SPEEDS.map(sp => <Chip key={sp} active={speed === sp} onClick={() => setPlaybackSpeed(sp)}>{sp}x</Chip>)}
                  </div>
                </div>
                {qualities.length > 1 && (
                  <div>
                    <p className="text-white/50 text-[11px] font-bold mb-1.5">الجودة</p>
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
                    <p className="text-white/80 text-xs font-bold">تشغيل الحلقة التالية تلقائياً</p>
                    <p className="text-white/40 text-[10px]">عدّ تنازلي 5 ثوانٍ في نهاية الحلقة</p>
                  </div>
                  <Toggle on={autoPlay} onChange={setAutoPlay} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-white/80 text-xs font-bold">زر تخطي المقدمة</p>
                  <Toggle on={skipIntroOn} onChange={v => { setSkipIntroOn(v); setPref('zord_skip_intro', v); }} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-white/80 text-xs font-bold">زر تخطي النهاية</p>
                  <Toggle on={skipOutroOn} onChange={v => { setSkipOutroOn(v); setPref('zord_skip_outro', v); }} />
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">مقدار تخطي المقدمة: {skipAmount} ثانية</p>
                  <input type="range" min={30} max={150} step={5} value={skipAmount}
                    onChange={e => { const v = Number(e.target.value); setSkipAmount(v); setPref('zord_skip_amount', v); }}
                    className="w-full" style={{ accentColor: ACCENT }} />
                </div>
<div className="pt-3 border-t border-white/10">
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">اختصارات لوحة المفاتيح</p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
                    {[['Space', 'تشغيل / إيقاف'], ['← →', '±10 ثوانٍ'], ['Shift + ← →', '±30 ثانية'], ['↑ ↓', 'الصوت'], ['F', 'ملء الشاشة'], ['M', 'كتم'], ['T', 'وضع المسرح'], ['P', 'صورة داخل صورة']].map(([k, l]) => (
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
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">ملف الترجمة</p>
                  <div className="flex flex-col gap-1.5">
                    <button onClick={() => applySub('off')} className={`text-right px-3 h-8 rounded-lg text-[11px] font-bold ${activeSub === 'off' ? 'text-white' : 'bg-white/10 text-white/60'}`} style={activeSub === 'off' ? { background: ACCENT } : {}}>بدون ترجمة</button>
                    {subs.map(s => (
                      <button key={s.id} onClick={() => applySub(s.id)} dir="auto"
                        className={`text-right px-3 h-8 rounded-lg text-[11px] font-bold truncate ${currentSub?.id === s.id ? 'text-white' : 'bg-white/10 text-white/60'}`}
                        style={currentSub?.id === s.id ? { background: ACCENT } : {}}>{s.label}</button>
                    ))}
                    {hlsSubs.map(s => (
                      <button key={s.id} onClick={() => applySub(s.id)} className={`text-right px-3 h-8 rounded-lg text-[11px] font-bold ${activeSub === s.id ? 'text-white' : 'bg-white/10 text-white/60'}`} style={activeSub === s.id ? { background: ACCENT } : {}}>{s.label} (من البث)</button>
                    ))}
                  </div>
                  <label className="mt-2 flex items-center justify-center gap-2 w-full py-2 rounded-lg bg-white/10 text-white text-[11px] font-bold cursor-pointer">
                    <Subtitles size={13} /> إضافة ملف ترجمة (.srt / .vtt / .ass)
                    <input type="file" accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; loadSubFile(f); }} />
                  </label>
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">حجم الخط</p>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.keys(SUB_SIZES).map(sz => <Chip key={sz} active={subSize === sz} onClick={() => { setSubSize(sz); setPref('zord_sub_size', sz); }}>{sz}</Chip>)}
                  </div>
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">لون النص</p>
                  <div className="flex gap-2">
                    {SUB_COLORS.map(c => (
                      <button key={c} onClick={() => { setSubColor(c); setPref('zord_sub_color', c); }} aria-label={c}
                        className="w-7 h-7 rounded-full border-2" style={{ background: c, borderColor: subColor === c ? ACCENT : 'rgba(255,255,255,0.2)' }} />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">شفافية الخلفية: {Math.round(subBg * 100)}%</p>
                  <input type="range" min={0} max={1} step={0.05} value={subBg}
                    onChange={e => { const v = Number(e.target.value); setSubBg(v); setPref('zord_sub_bg_opacity', v); setPref('zord_sub_bg', v > 0); }}
                    className="w-full" style={{ accentColor: ACCENT }} />
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">الارتفاع عن الأسفل: {subOffset}%</p>
                  <input type="range" min={0} max={40} step={1} value={subOffset}
                    onChange={e => { const v = Number(e.target.value); setSubOffset(v); setPref('zord_sub_offset', v); }}
                    className="w-full" style={{ accentColor: ACCENT }} />
                </div>
                <div>
                  <p className="text-white/50 text-[11px] font-bold mb-1.5">مزامنة الترجمة: {subDelay > 0 ? '+' : ''}{subDelay} ms</p>
                  <div className="flex items-center gap-1.5" dir="ltr">
                    {[-500, -100, 100, 500].map(d => (
                      <button key={d} onClick={() => setSubDelay(x => x + d)} className="flex-1 h-8 rounded-lg bg-white/10 text-white/80 text-[11px] font-bold">{d > 0 ? '+' : ''}{d}</button>
                    ))}
                    <button onClick={() => setSubDelay(0)} className="px-2 h-8 rounded-lg bg-white/10 text-white/60 text-[11px] font-bold">0</button>
                  </div>
                  <p className="text-white/35 text-[10px] mt-1">قيمة موجبة = تظهر الترجمة متأخرة</p>
                </div>
              </div>
            )}

            {settingsTab === 'audio' && (
              <div className="space-y-2">
                {audioTracks.length > 1 ? audioTracks.map(t => (
                  <button key={t.id} onClick={() => setAudio(t.id)} dir="auto"
                    className={`w-full text-right px-3 h-9 rounded-lg text-xs font-bold ${t.active ? 'text-white' : 'bg-white/10 text-white/60'}`}
                    style={t.active ? { background: ACCENT } : {}}>{t.label}{t.lang ? ` (${t.lang})` : ''}</button>
                )) : (
                  <p className="text-white/45 text-xs leading-relaxed">هذا الملف يحتوي مساراً صوتياً واحداً. تبديل المسارات يعمل مع البث (HLS) ومع ملفات MP4 متعددة المسارات في المتصفحات التي تدعم ذلك.</p>
                )}
              </div>
            )}

            {settingsTab === 'source' && !local && (
              <div className="space-y-2">
                <p className="text-white/60 text-xs font-bold">رابط مباشر لهذه الحلقة</p>
                <input value={directUrl} onChange={e => setDirectUrl(e.target.value)} dir="ltr" placeholder="https://example.com/episode.mp4"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
                <input value={subDraft.ar} onChange={e => setSubDraft(d => ({ ...d, ar: e.target.value }))} dir="ltr" placeholder="ترجمة عربية .vtt / .srt"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
                <input value={subDraft.en} onChange={e => setSubDraft(d => ({ ...d, en: e.target.value }))} dir="ltr" placeholder="English subtitles .vtt / .srt"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
                <button onClick={saveEpisodeSources} className="w-full py-2 rounded-lg text-white text-[11px] font-bold" style={{ background: ACCENT }}>حفظ وتشغيل</button>
                <p className="text-white/35 text-[10px]">الملفات من مجلدك أو من Google Drive لها الأولوية على الرابط المباشر.</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Episode grid ── */}
      <AnimatePresence>
        {panel === 'episodes' && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className={`${immersive ? 'absolute inset-x-0 bottom-0 z-40 max-h-[60vh] overflow-y-auto bg-black/95' : 'border-t border-white/10'} overflow-hidden`} dir="rtl">
            <div className="px-4 py-3">
              <div className="flex items-center justify-between mb-3">
                <button onClick={() => setPanel(null)} className="text-white/50 hover:text-white" aria-label="إغلاق"><X size={14} /></button>
                <p className="text-xs text-white/60 font-bold">{loadingEps ? 'جاري التحميل...' : `${epCount} حلقة`}</p>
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
