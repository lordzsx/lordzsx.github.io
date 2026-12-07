/**
 * VideoPlayer — Nova Engine v3.0
 * Real HLS/MP4 playback with purple UI identity
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import Hls from 'hls.js';
import { base44 } from '@/api/base44Client';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Settings, Monitor, Play, Pause, RotateCcw,
  Volume2, VolumeX, Maximize, Minimize, RefreshCw, AlertCircle,
  ChevronLeft, ChevronRight, List, X, Sparkles
} from 'lucide-react';
import { addToActivityLog } from '../pages/ActivityLog';
import { getSection } from '../lib/storage';
import EpisodeGrid from './EpisodeGrid';
import { getContinueFor, saveContinue } from '../lib/continueStore';
import { subtitleFileToUrl, guessSubtitleLang } from '../lib/subtitles';
import { jikanGet } from '../lib/jikan';

// ── Constants ────────────────────────────────────────────────────────────────
const SAVE_INTERVAL_MS = 10_000;
const AUTO_NEXT_SEC    = 5;
const COMPLETE_PCT     = 0.95;

// No third-party embed sources: the previous VidSrc / 2Embed embeds served
// episodes without a licence, so they were removed. The player still plays a
// direct stream link the user attaches to an episode.
const EMBED_SOURCES = [];

// ── Local storage helpers ────────────────────────────────────────────────────
const wKey  = id => `zord_watched_${id}`;
const loadW = id => {
  try {
    const value = JSON.parse(localStorage.getItem(wKey(id)) || '[]');
    return Array.isArray(value) ? value.filter(Number.isFinite) : [];
  } catch { return []; }
};
const saveW = (id, arr) => {
  try { localStorage.setItem(wKey(id), JSON.stringify(arr)); } catch { /* storage unavailable */ }
};

const pKey  = (id, ep) => `zord_pos_${id}_${ep}`;
const loadP = (id, ep) => { try { return parseFloat(localStorage.getItem(pKey(id, ep)) || '0'); } catch { return 0; } };
const saveP = (id, ep, t) => { try { localStorage.setItem(pKey(id, ep), String(t)); } catch { /* storage unavailable */ } };
const lastEpisodeKey = id => `zord_last_episode_${id}`;
const getSavedEpisode = id => {
  const savedProgress = Number(getContinueFor('anime', String(id))?.number);
  if (Number.isInteger(savedProgress) && savedProgress > 0) return savedProgress;
  try {
    const saved = Number(localStorage.getItem(lastEpisodeKey(id)));
    if (Number.isInteger(saved) && saved > 0) return saved;
  } catch { /* storage unavailable */ }
  return 1;
};
const hasSavedEpisode = id => {
  if (getContinueFor('anime', String(id))) return true;
  try { return localStorage.getItem(lastEpisodeKey(id)) !== null; } catch { return false; }
};

// Per-episode stream + subtitle sources (Arabic first by default)
const directKey = (id, ep) => `zord_direct_${id}_${ep}`;
const subsKey   = (id, ep) => `zord_subs_${id}_${ep}`;
const loadSubs  = (id, ep) => { try { return JSON.parse(localStorage.getItem(subsKey(id, ep)) || '[]'); } catch { return []; } };

// ── Format time ──────────────────────────────────────────────────────────────
const fmt = s => {
  if (!s || isNaN(s)) return '0:00';
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
};

// ── Main Component ───────────────────────────────────────────────────────────
export default function VideoPlayer({ malId, animeTitle, totalEpisodes, episodeDuration, onBack, imageUrl, local = null, workStatus }) {
  // `local` = { url, title, subs: [{ lang, label, url }] } — a video file opened from this device
  const videoRef      = useRef(null);
  const hlsRef        = useRef(null);
  const containerRef  = useRef(null);
  const saveTimerRef  = useRef(null);
  const hideUiTimer   = useRef(null);
  const historyIdRef  = useRef(null);

  // Episode state
  const playerRef = useRef(null);
  const [episode, setEpisode]         = useState(() => getSavedEpisode(malId));
  const [episodeList, setEpisodeList] = useState([]);
  const [loadingEps, setLoadingEps]   = useState(Boolean(malId));
  const [refreshingEps, setRefreshingEps] = useState(false);
  const [episodesError, setEpisodesError] = useState(null);
  const episodeListRef = useRef([]);
  const episodeFetchRef = useRef(false);
  const episodeRequestIdRef = useRef(0);
  const lastEpisodeFetchRef = useRef(0);
  const expectedEpisodeCountRef = useRef(totalEpisodes);
  expectedEpisodeCountRef.current = totalEpisodes;
  const userSelectedEpisodeRef = useRef(false);
  const [watchedEps, setWatchedEps]   = useState(() => loadW(malId));

  // Playback state
  const [srcIdx, setSrcIdx]           = useState(0);
  const [videoUrl, setVideoUrl]       = useState(null);   // resolved m3u8/mp4
  const [loadingVideo, setLoadingVideo] = useState(true);
  const [allFailed, setAllFailed]     = useState(false);
  const [playbackError, setPlaybackError] = useState(null);
  const [sourceError, setSourceError] = useState(null);
  const [currentSrcKey, setCurrentSrcKey] = useState(EMBED_SOURCES[0]?.key || 'direct');

  // Player controls state
  const [playing, setPlaying]         = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration]       = useState(0);
  const [volume, setVolume]           = useState(1);
  const [muted, setMuted]             = useState(false);
  const [fullscreen, setFullscreen]   = useState(false);
  const [showUi, setShowUi]           = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showEpisodes, setShowEpisodes] = useState(() => !local);
  const [speed, setSpeed]             = useState(1);
  const [quality, setQuality]         = useState('auto');
  const [qualities, setQualities]     = useState([]);

  // Subtitles (Arabic default, English available) + per-episode sources
  const [subTracks, setSubTracks]     = useState([]);
  const [hlsSubs, setHlsSubs]         = useState([]);
  const [activeSub, setActiveSub]     = useState(() => localStorage.getItem('zord_sub_lang') || 'ar');
  const [directUrl, setDirectUrl]     = useState('');
  const [subDraft, setSubDraft]       = useState({ ar: '', en: '' });

  // Auto-next
  const [autoNextCountdown, setAutoNextCountdown] = useState(null);
  const [autoPlay, setAutoPlay] = useState(() => {
    try { return localStorage.getItem('zord_autoplay') !== 'false'; } catch { return true; }
  });

  const epCount  = episodeList.length || totalEpisodes || 0;
  const canNext  = epCount > 0 && episode < epCount;
  const canPrev  = episode > 1;

  // ── Fetch every available episode page; refresh on return and periodically ──
  const loadEpisodes = useCallback(async (
    /** @type {{ force?: boolean, signal?: AbortSignal }} */ options = {},
  ) => {
    const { force = false, signal } = options;
    if (!malId || episodeFetchRef.current) return;
    episodeFetchRef.current = true;
    const requestId = ++episodeRequestIdRef.current;
    const hasCachedList = episodeListRef.current.length > 0;
    setLoadingEps(!hasCachedList);
    setRefreshingEps(hasCachedList);
    setEpisodesError(null);
    try {
      const all = [];
      let page = 1;
      let hasNext = true;
      while (hasNext) {
        if (signal?.aborted || requestId !== episodeRequestIdRef.current) return;
        const result = await jikanGet(`/anime/${malId}/episodes?page=${page}`, {
          allowCache: !force,
          signal,
        });
        if (!Array.isArray(result?.data)) {
          throw new Error('استجابة قائمة الحلقات غير صالحة');
        }
        const batch = result.data;
        if (!batch.length && result.pagination?.has_next_page) {
          throw new Error('تعذّر تحميل بقية صفحات الحلقات');
        }
        all.push(...batch);
        hasNext = result.pagination?.has_next_page === true;
        page += 1;
        if (hasNext) await new Promise(resolve => setTimeout(resolve, 400));
      }
      if (!all.length && expectedEpisodeCountRef.current > 0) {
        throw new Error('لم يُرجع مصدر الحلقات أي نتائج');
      }
      episodeListRef.current = all;
      setEpisodeList(all);
      lastEpisodeFetchRef.current = Date.now();
    } catch (error) {
      if (!signal?.aborted && requestId === episodeRequestIdRef.current) {
        setEpisodesError(error?.message || 'تعذّر تحميل الحلقات من Jikan');
      }
    } finally {
      if (requestId === episodeRequestIdRef.current) {
        episodeFetchRef.current = false;
      }
      if (!signal?.aborted && requestId === episodeRequestIdRef.current) {
        setLoadingEps(false);
        setRefreshingEps(false);
      }
    }
  }, [malId]);

  useEffect(() => {
    const controller = new AbortController();
    loadEpisodes({ signal: controller.signal });
    const refreshIfStale = () => {
      if (
        document.visibilityState === 'visible'
        && Date.now() - lastEpisodeFetchRef.current >= 15 * 60 * 1000
      ) {
        loadEpisodes({ force: true });
      }
    };
    const interval = window.setInterval(refreshIfStale, 15 * 60 * 1000);
    document.addEventListener('visibilitychange', refreshIfStale);
    return () => {
      controller.abort();
      episodeRequestIdRef.current += 1;
      episodeFetchRef.current = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshIfStale);
    };
  }, [loadEpisodes]);

  useEffect(() => {
    episodeListRef.current = episodeList;
  }, [episodeList]);

  // ── Load watch history ────────────────────────────────────────────────────
  useEffect(() => {
    if (!malId) return;
    const localContinue = getContinueFor('anime', String(malId));
    if (localContinue || hasSavedEpisode(malId)) {
      setEpisode(getSavedEpisode(malId));
      return;
    }
    base44.entities.WatchHistory.filter({ malId })
      .then(results => {
        const saved = Number(results[0]?.episodeNumber);
        if (!userSelectedEpisodeRef.current && Number.isInteger(saved) && saved > 0) {
          historyIdRef.current = results[0].id;
          setEpisode(saved);
          try { localStorage.setItem(lastEpisodeKey(malId), String(saved)); } catch { /* storage unavailable */ }
        }
      }).catch(() => {});
  }, [malId]);

  useEffect(() => {
    episodeListRef.current = [];
    lastEpisodeFetchRef.current = 0;
    historyIdRef.current = null;
    userSelectedEpisodeRef.current = false;
    setEpisodeList([]);
    setWatchedEps(loadW(malId));
    setEpisode(getSavedEpisode(malId));
  }, [malId]);

  // ── Mark watched if completed ─────────────────────────────────────────────
  useEffect(() => {
    if (!malId) return;
    const entry = getSection('anime').find(a => a.malId === String(malId));
    if (entry?.status === 'مكتمل') {
      const total = entry.episodes || totalEpisodes || episodeList.length;
      if (total > 0) {
        const ids = Array.from({ length: total }, (_, i) => i + 1);
        const merged = [...new Set([...loadW(malId), ...ids])];
        saveW(malId, merged);
        setWatchedEps(merged);
      }
    }
  }, [malId, totalEpisodes, episodeList.length]);

  // ── Resolve video URL from embed sources ──────────────────────────────────
  const resolveVideo = useCallback(async (ep, startIdx = 0) => {
    setLoadingVideo(true);
    setAllFailed(false);
    setPlaybackError(null);
    setSourceError(null);
    setVideoUrl(null);
    setPlaying(false);
    setHlsSubs([]);

    if (local?.url) {
      setSubTracks(local.subs || []);
      setVideoUrl({ url: local.url, type: 'direct', sourceLabel: 'ملف من جهازك', isLocal: true });
      setLoadingVideo(false);
      return;
    }

    // Saved subtitle files for this episode (Arabic + English)
    const savedSubs = loadSubs(malId, ep);
    setSubTracks(savedSubs);
    setSubDraft({
      ar: savedSubs.find(t => t.lang === 'ar')?.url || '',
      en: savedSubs.find(t => t.lang === 'en')?.url || '',
    });

    // A direct stream the user attached to this episode wins over every embed
    let savedDirect = '';
    try { savedDirect = localStorage.getItem(directKey(malId, ep)) || ''; } catch { /* storage unavailable */ }
    setDirectUrl(savedDirect);
    if (savedDirect) {
      try {
        const parsed = new URL(savedDirect);
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported protocol');
      } catch {
        setPlaybackError('رابط التشغيل المحفوظ غير صالح. حدّثه من إعدادات المشغل.');
        setAllFailed(true);
        setLoadingVideo(false);
        return;
      }
      setCurrentSrcKey('direct');
      setVideoUrl({ url: savedDirect, type: 'direct', sourceLabel: 'رابط مباشر' });
      setLoadingVideo(false);
      return;
    }

    for (let i = startIdx; i < EMBED_SOURCES.length; i++) {
      const src = EMBED_SOURCES[i];
      setSrcIdx(i);
      setCurrentSrcKey(src.key);

      // Try to get the embed URL and extract a direct stream link
      const embedUrl = src.getUrl(malId, ep, animeTitle);

      // Attempt direct stream resolution via a CORS proxy pattern
      // Since we can't bypass CORS from the browser, we use the embed URL directly in an iframe
      // but ALSO try known direct API endpoints for vidsrc-family providers
      let resolved = null;

      try {
        // VidSrc family has a known pattern for direct stream fetch
        if (src.key === 'vidsrc') {
          const apiUrl = `https://vidsrc.to/embed/anime/${malId}/${ep}`;
          resolved = apiUrl; // fallback to direct embed
        } else if (src.key === 'vidsrc2') {
          resolved = `https://vidsrc.me/embed/anime?mal_id=${malId}&episode=${ep}`;
        } else if (src.key === 'vidsrc3') {
          resolved = `https://vidsrc.xyz/embed/anime?mal_id=${malId}&ep=${ep}`;
        } else {
          resolved = embedUrl;
        }

        if (resolved) {
          setVideoUrl({ url: resolved, type: 'embed', sourceKey: src.key, sourceLabel: src.label });
          setLoadingVideo(false);
          return;
        }
      } catch {
        // try next
      }
    }

    setAllFailed(true);
    setLoadingVideo(false);
  }, [malId, animeTitle, local]);

  useEffect(() => {
    if (episode) resolveVideo(episode, 0);
  }, [episode, malId, local?.url, local?.subs?.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── HLS / video setup ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!videoUrl || videoUrl.type === 'embed') return;
    const video = videoRef.current;
    if (!video) return;

    // Clean up previous HLS instance
    if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }

    const url = videoUrl.url;
    const isHls = url.includes('.m3u8');

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        const levels = data.levels.map((l, i) => ({
          id: i,
          label: l.height ? `${l.height}p` : `Level ${i}`,
        }));
        setQualities([{ id: -1, label: 'Auto' }, ...levels]);

        // Subtitle tracks inside the stream — Arabic selected first
        const subs = (data.subtitleTracks || []).map((t, i) => ({
          lang: String(t.lang || '').toLowerCase(),
          label: t.name || t.lang || `ترجمة ${i + 1}`,
        }));
        setHlsSubs(subs);
        const wanted = localStorage.getItem('zord_sub_lang') || 'ar';
        if (wanted !== 'off' && subs.length) {
          let idx = subs.findIndex(s => s.lang.startsWith(wanted));
          if (idx < 0) idx = subs.findIndex(s => s.lang.startsWith('en'));
          if (idx >= 0) { hls.subtitleTrack = idx; hls.subtitleDisplay = true; }
        }

        video.play().then(() => setPlaying(true)).catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) resolveVideo(episode, srcIdx + 1);
      });
      hlsRef.current = hls;
    } else if (video.canPlayType('application/vnd.apple.mpegurl') && isHls) {
      video.src = url;
      video.play().then(() => setPlaying(true)).catch(() => {});
    } else if (!isHls) {
      video.src = url;
      video.play().then(() => setPlaying(true)).catch(() => {});
    }

    // Restore position
    const saved = loadP(malId, episode);
    if (saved > 5) {
      video.addEventListener('loadedmetadata', () => { video.currentTime = saved; }, { once: true });
    }

    return () => {
      if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
    };
  }, [videoUrl]);

  // ── Video event listeners ──────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTime     = () => setCurrentTime(video.currentTime);
    const onDuration = () => setDuration(video.duration);
    const onPlay     = () => setPlaying(true);
    const onPause    = () => setPlaying(false);
    const onEnded    = () => {
      markWatched(episode);
      if (autoPlay && canNext) setAutoNextCountdown(AUTO_NEXT_SEC);
    };

    video.addEventListener('timeupdate', onTime);
    video.addEventListener('durationchange', onDuration);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);

    return () => {
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('durationchange', onDuration);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
    };
  }, [episode, canNext, autoPlay]);

  // ── Save progress every 10s ───────────────────────────────────────────────
  useEffect(() => {
    saveTimerRef.current = setInterval(() => {
      const video = videoRef.current;
      if (!video || !malId) return;
      const t = video.currentTime;
      saveP(malId, episode, t);
      if (t > 5) saveContinue({ type: 'anime', malId: String(malId), title: animeTitle, imageUrl: imageUrl || null, unit: 'episode', number: episode, time: Math.floor(t), duration: Math.floor(video.duration || 0) });
      const data = { malId, animeTitle, episodeNumber: episode, currentTime: Math.floor(t), totalEpisodes: epCount || null };
      if (historyIdRef.current) {
        base44.entities.WatchHistory.update(historyIdRef.current, data).catch(() => {});
      } else {
        base44.entities.WatchHistory.create(data).then(c => { historyIdRef.current = c.id; }).catch(() => {});
      }
      // Auto-complete detection
      if (video.duration > 0 && t / video.duration >= COMPLETE_PCT) markWatched(episode);
    }, SAVE_INTERVAL_MS);
    return () => clearInterval(saveTimerRef.current);
  }, [episode, malId, animeTitle, epCount]);

  // ── Auto-next countdown ───────────────────────────────────────────────────
  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) { changeEpisode(episode + 1); return; }
    const t = setTimeout(() => setAutoNextCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [autoNextCountdown]);

  // ── UI auto-hide ──────────────────────────────────────────────────────────
  const touchUi = useCallback(() => {
    setShowUi(true);
    clearTimeout(hideUiTimer.current);
    // Only auto-hide if playing and not embed
    if (videoUrl?.type !== 'embed') {
      hideUiTimer.current = setTimeout(() => setShowUi(false), 3000);
    }
  }, [videoUrl]);

  useEffect(() => { touchUi(); return () => clearTimeout(hideUiTimer.current); }, [playing]);

  // ── Fullscreen ────────────────────────────────────────────────────────────
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (!fullscreen) playerRef.current?.requestFullscreen?.();
    else document.exitFullscreen?.();
  };

  // ── Hide nav in fullscreen ────────────────────────────────────────────────
  useEffect(() => {
    const nav = document.getElementById('zord-layout-nav');
    if (nav) nav.style.display = fullscreen ? 'none' : '';
    return () => { if (nav) nav.style.display = ''; };
  }, [fullscreen]);

  // ── Controls ──────────────────────────────────────────────────────────────
  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    playing ? v.pause() : v.play();
  };

  const seek = (delta) => {
    const v = videoRef.current;
    if (v) v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta));
  };

  const setVol = (val) => {
    const v = videoRef.current;
    if (v) { v.volume = val; setVolume(val); setMuted(val === 0); }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const setPlaybackSpeed = (s) => {
    const v = videoRef.current;
    if (v) v.playbackRate = s;
    setSpeed(s);
  };

  const setQualityLevel = (id) => {
    if (hlsRef.current) hlsRef.current.currentLevel = id;
    setQuality(id === -1 ? 'auto' : String(id));
  };

  // ── Subtitles ─────────────────────────────────────────────────────────────
  const applySub = (lang) => {
    setActiveSub(lang);
    try { localStorage.setItem('zord_sub_lang', lang); } catch { /* storage unavailable */ }
    if (hlsRef.current && hlsSubs.length) {
      if (lang === 'off') { hlsRef.current.subtitleTrack = -1; hlsRef.current.subtitleDisplay = false; }
      else {
        const idx = hlsSubs.findIndex(s => s.lang.startsWith(lang));
        if (idx >= 0) { hlsRef.current.subtitleTrack = idx; hlsRef.current.subtitleDisplay = true; }
      }
    }
  };

  // Keep native <track> elements in sync with the chosen language
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !v.textTracks) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      const t = v.textTracks[i];
      const lang = String(t.language || '').toLowerCase();
      t.mode = activeSub !== 'off' && lang.startsWith(activeSub) ? 'showing' : 'disabled';
    }
  }, [activeSub, subTracks, videoUrl]);

  const saveEpisodeSources = () => {
    const streamUrl = directUrl.trim();
    if (streamUrl) {
      try {
        const parsed = new URL(streamUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported protocol');
      } catch {
        setSourceError('أدخل رابط تشغيل صالحاً يبدأ بـ https:// أو http://');
        return;
      }
    }
    const list = [];
    if (subDraft.ar.trim()) list.push({ lang: 'ar', label: 'العربية', url: subDraft.ar.trim() });
    if (subDraft.en.trim()) list.push({ lang: 'en', label: 'English', url: subDraft.en.trim() });
    try {
      localStorage.setItem(directKey(malId, episode), streamUrl);
      localStorage.setItem(subsKey(malId, episode), JSON.stringify(list));
    } catch {
      setSourceError('تعذّر حفظ المصدر في هذا الجهاز. تحقق من مساحة التخزين.');
      return;
    }
    setSourceError(null);
    setSubTracks(list);
    setShowSettings(false);
    resolveVideo(episode, 0);
  };

  const markWatched = useCallback((ep) => {
    setWatchedEps(prev => {
      const merged = [...new Set([...prev, ep])];
      saveW(malId, merged);
      return merged;
    });
  }, [malId]);

  const changeEpisode = useCallback((ep) => {
    userSelectedEpisodeRef.current = true;
    const v = videoRef.current;
    if (v) {
      saveP(malId, episode, v.currentTime);
      if (v.currentTime > 5) {
        saveContinue({
          type: 'anime',
          malId: String(malId),
          title: animeTitle,
          imageUrl: imageUrl || null,
          unit: 'episode',
          number: episode,
          time: Math.floor(v.currentTime),
          duration: Math.floor(v.duration || 0),
        });
      }
      v.pause();
    }
    setAutoNextCountdown(null);
    setShowEpisodes(false);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setQualities([]);
    setEpisode(ep);
    try { localStorage.setItem(lastEpisodeKey(malId), String(ep)); } catch { /* storage unavailable */ }
    addToActivityLog({ id: `anime_${malId}_ep_${ep}`, title: `${animeTitle} — الحلقة ${ep}`, section: 'anime', malId });
  }, [malId, episode, animeTitle, imageUrl]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const h = (e) => {
      if (['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay(); }
      if (e.key === 'ArrowRight') seek(10);
      if (e.key === 'ArrowLeft')  seek(-10);
      if (e.key === 'f') toggleFullscreen();
      if (e.key === 'm') toggleMute();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [playing, fullscreen]);

  // ── Progress bar click ────────────────────────────────────────────────────
  const handleProgressClick = (e) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct  = (e.clientX - rect.left) / rect.width;
    v.currentTime = pct * v.duration;
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  // ── Extras for the new player UI ─────────────────────────────────────────
  const epTitle = episodeList[episode - 1]?.title || '';
  const bufferedPct = (() => {
    const v = videoRef.current;
    try { if (v && v.buffered?.length && duration) return (v.buffered.end(v.buffered.length - 1) / duration) * 100; } catch { /* ignore */ }
    return 0;
  })();

  const scrubTo = (clientX, el) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    const r = el.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    v.currentTime = pct * v.duration;
    setCurrentTime(v.currentTime);
  };
  const onBarDown = (e) => {
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    scrubTo(e.clientX, el);
    const move = (ev) => scrubTo(ev.clientX, el);
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    touchUi();
  };

  const lastTap = useRef({ t: 0, side: null });
  const [tapFx, setTapFx] = useState(null);
  const onVideoTap = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const side = e.clientX - r.left < r.width / 2 ? 'left' : 'right';
    const now = Date.now();
    if (now - lastTap.current.t < 300 && lastTap.current.side === side) {
      seek(side === 'left' ? -10 : 10);
      setTapFx(side); setTimeout(() => setTapFx(null), 500);
      lastTap.current = { t: 0, side: null };
      return;
    }
    lastTap.current = { t: now, side };
    if (showUi) setShowUi(false); else touchUi();
  };

  const toggleFull = async () => {
    try {
      if (!document.fullscreenElement) {
        await playerRef.current?.requestFullscreen?.();
        try {
          const orientation = /** @type {ScreenOrientation & { lock?: (value: string) => Promise<void> }} */ (screen.orientation);
          await orientation.lock?.('landscape');
        } catch { /* not supported */ }
      } else {
        try { screen.orientation?.unlock?.(); } catch { /* ignore */ }
        await document.exitFullscreen?.();
      }
    } catch { /* ignore */ }
  };

  const castVideo = () => {
    const v = videoRef.current;
    if (v?.remote?.prompt) v.remote.prompt().catch(() => {});
  };
  const openNova = () => {
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* ignore */ }
    v_pause();
    window.dispatchEvent(new Event('zord_open_nova'));
  };
  function v_pause() { try { videoRef.current?.pause(); } catch { /* ignore */ } }

  const ACCENT = '#7c3aed';
  const IconBtn = ({ onClick, label, children, className = '' }) => (
    <button onClick={(e) => { e.stopPropagation(); onClick?.(); touchUi(); }} aria-label={label} title={label}
      className={`flex items-center justify-center rounded-full text-white/90 hover:text-white active:scale-90 transition-transform ${className}`}>
      {children}
    </button>
  );
  const Replay10 = ({ fwd = false }) => (
    <span className="relative inline-flex items-center justify-center w-9 h-9">
      <RotateCcw size={30} strokeWidth={1.8} className={fwd ? '-scale-x-100' : ''} style={{ color: ACCENT }} />
      <span className="absolute text-[10px] font-black text-white" style={{ marginTop: 2 }}>10</span>
    </span>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div ref={playerRef} className={`relative bg-black overflow-hidden select-none ${fullscreen ? 'w-screen h-screen flex flex-col' : 'rounded-3xl border border-white/10'}`} dir="ltr">

      {/* ── Top bar ── */}
      <div className={`flex items-center gap-3 px-3 sm:px-4 py-3 ${fullscreen ? `absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/85 to-transparent transition-opacity ${showUi ? 'opacity-100' : 'opacity-0 pointer-events-none'}` : 'bg-black'}`}>
        {onBack && (
          <IconBtn onClick={() => { if (fullscreen) toggleFull(); onBack(); }} label="رجوع" className="w-9 h-9 flex-shrink-0">
            <ArrowLeft size={22} />
          </IconBtn>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-white text-[15px] font-bold leading-tight truncate" dir="auto">{animeTitle}</p>
          <p className="text-white/60 text-[11.5px] truncate text-left" dir="rtl" style={{ textAlign: "left" }}>{local ? 'ملف من جهازك' : `${epTitle ? `${epTitle} - ` : ''}الحلقة ${episode}`}</p>
        </div>
        <button onClick={openNova} className="flex items-center gap-2 h-9 pl-1 pr-3 rounded-full text-white text-xs font-bold flex-shrink-0 hover:bg-white/5">
          <span className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: ACCENT }}><Sparkles size={13} /></span>
          <span className="hidden sm:inline">Nova</span>
        </button>
        <IconBtn onClick={() => setShowSettings(s => !s)} label="الإعدادات" className={`w-9 h-9 flex-shrink-0 ${showSettings ? 'bg-white/10' : ''}`}>
          <Settings size={19} />
        </IconBtn>
        <IconBtn onClick={castVideo} label="العرض على التلفاز" className="w-9 h-9 flex-shrink-0">
          <Monitor size={19} />
        </IconBtn>
      </div>

      {/* ── Video ── */}
      <div
        ref={containerRef}
        className={`relative bg-black ${fullscreen ? 'flex-1' : 'aspect-video mx-1.5 sm:mx-2 rounded-2xl overflow-hidden'}`}
        onMouseMove={touchUi}
      >
        {loadingVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-10 gap-3">
            <div className="w-11 h-11 rounded-full border-[3px] animate-spin" style={{ borderColor: `${ACCENT}33`, borderTopColor: ACCENT }} />
            <p className="text-white/50 text-xs" dir="rtl">جاري تحميل الحلقة...</p>
          </div>
        )}

        {allFailed && !loadingVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-10 gap-3 px-6 text-center" dir="rtl">
            <AlertCircle size={38} style={{ color: ACCENT }} />
            <p className="text-white/85 text-sm font-bold">لا يوجد مصدر تشغيل لهذه الحلقة داخل التطبيق</p>
            <p className="text-white/45 text-xs">{playbackError || 'اختر حلقة من القائمة أو استخدم إحدى منصات المشاهدة الرسمية أعلاه. ويمكنك إضافة رابط تملك حق استخدامه من الإعدادات.'}</p>
            <div className="flex gap-2 mt-1">
              <button onClick={() => resolveVideo(episode, 0)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold" style={{ background: ACCENT }}>
                <RefreshCw size={12} /> إعادة المحاولة
              </button>
              <button onClick={() => setShowSettings(true)} className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold">إضافة رابط</button>
            </div>
          </div>
        )}
        {playbackError && !loadingVideo && !allFailed && videoUrl?.type !== 'embed' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/95 z-10 gap-3 px-6 text-center" dir="rtl" role="alert">
            <AlertCircle size={34} style={{ color: ACCENT }} />
            <p className="text-white/80 text-xs">{playbackError}</p>
            <button onClick={() => setShowSettings(true)} className="rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white">
              تعديل رابط التشغيل
            </button>
          </div>
        )}

        {!loadingVideo && !allFailed && videoUrl?.type === 'embed' && (
          <iframe key={`${videoUrl.url}-${episode}`} src={videoUrl.url} className="absolute inset-0 w-full h-full"
            allowFullScreen allow="autoplay; fullscreen; picture-in-picture; encrypted-media" referrerPolicy="no-referrer" />
        )}

        <style>{(() => {
          let size = 'متوسط', color = '#ffffff', bg = true;
          try {
            size = localStorage.getItem('zord_sub_size') || size;
            color = localStorage.getItem('zord_sub_color') || color;
            bg = localStorage.getItem('zord_sub_bg') !== 'false';
          } catch { /* ignore */ }
          const px = { 'صغير': 16, 'متوسط': 22, 'كبير': 28, 'كبير جداً': 34 }[size] || 22;
          const safe = /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#ffffff';
          const ar = activeSub === 'ar';
          return `video::cue{font-size:${px}px;color:${safe};background:${bg ? 'rgba(0,0,0,0.78)' : 'transparent'};font-family:Cairo,'Noto Naskh Arabic',sans-serif;line-height:1.5;unicode-bidi:plaintext;${ar ? 'direction:rtl;' : ''}text-shadow:0 1px 2px rgba(0,0,0,0.9)}`;
        })()}</style>
        <video
          ref={videoRef}
          className={`absolute inset-0 w-full h-full object-contain ${videoUrl?.type === 'embed' ? 'hidden' : 'block'}`}
          playsInline
          onClick={onVideoTap}
          onError={() => {
            if (videoUrl?.type === 'direct') {
              setPlaybackError('تعذّر تحميل رابط الفيديو. تحقق من الرابط أو جرّب مصدراً آخر.');
            }
          }}
        >
          {subTracks.map(t => (
            <track key={`${t.lang}-${t.url}`} kind="subtitles" src={t.url} srcLang={t.lang} label={t.label} default={t.lang === 'ar'} />
          ))}
        </video>

        {/* Double-tap feedback */}
        <AnimatePresence>
          {tapFx && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className={`absolute top-1/2 -translate-y-1/2 ${tapFx === 'left' ? 'left-6' : 'right-6'} w-16 h-16 rounded-full bg-white/15 backdrop-blur flex items-center justify-center text-white text-xs font-black pointer-events-none`}>
              {tapFx === 'left' ? '-10' : '+10'}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Big centre play when paused */}
        {!playing && !loadingVideo && !allFailed && videoUrl?.type !== 'embed' && (
          <button onClick={(e) => { e.stopPropagation(); togglePlay(); }} aria-label="تشغيل"
            className="absolute inset-0 m-auto w-16 h-16 rounded-full flex items-center justify-center shadow-2xl z-10"
            style={{ background: `${ACCENT}e6` }}>
            <Play size={28} className="text-white translate-x-0.5" fill="currentColor" />
          </button>
        )}

        {/* Auto-next */}
        <AnimatePresence>
          {autoNextCountdown !== null && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className="absolute bottom-4 right-4 flex items-center gap-3 bg-black/90 rounded-2xl px-4 py-3 border z-20" style={{ borderColor: `${ACCENT}55` }} dir="rtl">
              <p className="text-white text-xs font-bold">الحلقة {episode + 1} بعد {autoNextCountdown}</p>
              <button onClick={() => setAutoNextCountdown(null)} className="text-white/50 hover:text-white"><X size={14} /></button>
              <button onClick={() => { setAutoNextCountdown(null); changeEpisode(episode + 1); }} className="px-3 py-1.5 rounded-xl text-white text-[11px] font-bold" style={{ background: ACCENT }}>الآن</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Bottom controls ── */}
      {videoUrl?.type !== 'embed' ? (
        <div className={`px-3 sm:px-5 pt-3 pb-3 ${fullscreen ? `absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/90 to-transparent transition-opacity ${showUi ? 'opacity-100' : 'opacity-0 pointer-events-none'}` : 'bg-black'}`}>
          <div className="flex items-center gap-3 sm:gap-5">
            <IconBtn onClick={togglePlay} label={playing ? 'إيقاف مؤقت' : 'تشغيل'} className="w-10 h-10 flex-shrink-0">
              {playing ? <Pause size={30} fill={ACCENT} style={{ color: ACCENT }} /> : <Play size={30} fill={ACCENT} style={{ color: ACCENT }} />}
            </IconBtn>
            <IconBtn onClick={() => seek(-10)} label="رجوع 10 ثوانٍ" className="flex-shrink-0"><Replay10 /></IconBtn>
            <IconBtn onClick={() => seek(10)} label="تقديم 10 ثوانٍ" className="flex-shrink-0"><Replay10 fwd /></IconBtn>
            <span className="text-white text-[12.5px] sm:text-sm font-semibold tabular-nums flex-shrink-0">{fmt(currentTime)} / {fmt(duration)}</span>

            {/* progress */}
            <div className="flex-1 min-w-[60px] h-6 flex items-center cursor-pointer touch-none group" onPointerDown={onBarDown} role="slider" aria-label="التقدم"
              aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(currentTime)}>
              <div className="relative w-full h-1.5 rounded-full bg-white/15">
                <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${bufferedPct}%` }} />
                <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${progress}%`, background: ACCENT }} />
                <div className="absolute top-1/2 w-4 h-4 -mt-2 -ml-2 rounded-full bg-white shadow-lg" style={{ left: `${progress}%`, boxShadow: `0 0 0 4px ${ACCENT}` }} />
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
              <IconBtn onClick={toggleMute} label="الصوت">
                {muted || volume === 0 ? <VolumeX size={22} style={{ color: ACCENT }} /> : <Volume2 size={22} style={{ color: ACCENT }} />}
              </IconBtn>
              <input type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume}
                onChange={e => setVol(parseFloat(e.target.value))} aria-label="مستوى الصوت"
                className="w-20 h-1.5 cursor-pointer" style={{ accentColor: ACCENT }} />
            </div>
            <IconBtn onClick={toggleMute} label="الصوت" className="sm:hidden flex-shrink-0">
              {muted || volume === 0 ? <VolumeX size={21} style={{ color: ACCENT }} /> : <Volume2 size={21} style={{ color: ACCENT }} />}
            </IconBtn>
            <IconBtn onClick={toggleFull} label="ملء الشاشة" className="flex-shrink-0">
              {fullscreen ? <Minimize size={22} /> : <Maximize size={22} />}
            </IconBtn>
          </div>

          {/* episode strip */}
          {!local && <div className="flex items-center justify-between gap-2 mt-2.5" dir="rtl">
            <button onClick={() => canPrev && changeEpisode(episode - 1)} disabled={!canPrev}
              className="flex items-center gap-1 px-3 h-8 rounded-full bg-white/10 border border-white/10 text-white/85 text-[11px] font-bold disabled:opacity-30">
              <ChevronRight size={14} /> السابقة
            </button>
            <button onClick={() => setShowEpisodes(s => !s)} className="flex items-center gap-1.5 px-3 h-8 rounded-full bg-white/10 border border-white/10 text-white/85 text-[11px] font-bold">
              <List size={13} /> الحلقات {epCount ? `(${episode}/${epCount})` : ''}
            </button>
            <button onClick={() => canNext && changeEpisode(episode + 1)} disabled={!canNext}
              className="flex items-center gap-1 px-3 h-8 rounded-full text-white text-[11px] font-bold disabled:opacity-30" style={{ background: ACCENT }}>
              التالية <ChevronLeft size={14} />
            </button>
          </div>}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-black" dir="rtl">
          <button onClick={() => canPrev && changeEpisode(episode - 1)} disabled={!canPrev} className="px-3 h-8 rounded-full bg-white/10 text-white text-xs font-bold disabled:opacity-30">السابقة</button>
          <span className="text-white/50 text-xs">{episode} / {epCount || '?'}</span>
          <button onClick={() => canNext && changeEpisode(episode + 1)} disabled={!canNext} className="px-3 h-8 rounded-full text-white text-xs font-bold disabled:opacity-30" style={{ background: ACCENT }}>التالية</button>
        </div>
      )}

      {/* ── Settings panel ── */}
      <AnimatePresence>
        {showSettings && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
            className={`${fullscreen ? 'absolute right-3 top-16 z-40 w-[min(340px,90vw)] max-h-[75vh] overflow-y-auto rounded-2xl' : 'border-t border-white/10'} bg-[#0d0b14] px-4 py-4`} dir="rtl"
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-white text-sm font-black">إعدادات المشغل</p>
              <button onClick={() => setShowSettings(false)} className="text-white/50 hover:text-white"><X size={15} /></button>
            </div>

            <p className="text-white/50 text-[11px] font-bold mb-1.5">السرعة</p>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map(sp => (
                <button key={sp} onClick={() => setPlaybackSpeed(sp)}
                  className={`px-2.5 h-7 rounded-lg text-[11px] font-bold ${speed === sp ? 'text-white' : 'bg-white/10 text-white/60'}`}
                  style={speed === sp ? { background: ACCENT } : {}}>{sp}x</button>
              ))}
            </div>

            <p className="text-white/50 text-[11px] font-bold mb-1.5">الترجمة</p>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {[['ar', 'العربية'], ['en', 'English'], ['off', 'بدون']].map(([k, l]) => (
                <button key={k} onClick={() => applySub(k)}
                  className={`px-2.5 h-7 rounded-lg text-[11px] font-bold ${activeSub === k ? 'text-white' : 'bg-white/10 text-white/60'}`}
                  style={activeSub === k ? { background: ACCENT } : {}}>{l}</button>
              ))}
            </div>

            {qualities.length > 1 && (
              <>
                <p className="text-white/50 text-[11px] font-bold mb-1.5">الجودة</p>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {qualities.map(q => (
                    <button key={q.id} onClick={() => setQualityLevel(q.id)}
                      className={`px-2.5 h-7 rounded-lg text-[11px] font-bold ${String(quality) === String(q.id === -1 ? 'auto' : q.id) ? 'text-white' : 'bg-white/10 text-white/60'}`}
                      style={String(quality) === String(q.id === -1 ? 'auto' : q.id) ? { background: ACCENT } : {}}>{q.label}</button>
                  ))}
                </div>
              </>
            )}

            <div className="flex items-center justify-between py-2 border-t border-white/10">
              <p className="text-white/70 text-xs">تشغيل الحلقة التالية تلقائياً</p>
              <button
                onClick={() => {
                  const next = !autoPlay;
                  setAutoPlay(next);
                  try { localStorage.setItem('zord_autoplay', String(next)); } catch { /* storage unavailable */ }
                  touchUi();
                }}
                aria-pressed={autoPlay}
                className="w-10 h-5 rounded-full relative transition-colors" style={{ background: autoPlay ? ACCENT : 'rgba(255,255,255,0.2)' }}>
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${autoPlay ? 'left-5' : 'left-0.5'}`} />
              </button>
            </div>

            <div className="pt-3 border-t border-white/10 space-y-2">
              <p className="text-white/60 text-xs font-bold">ملف ترجمة من جهازك</p>
              <label className="flex items-center justify-center gap-2 w-full py-2 rounded-lg bg-white/10 text-white text-[11px] font-bold cursor-pointer">
                اختر ملف .srt أو .vtt
                <input type="file" accept=".srt,.vtt,text/vtt,application/x-subrip" className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]; e.target.value = '';
                    if (!f) return;
                    const lang = await guessSubtitleLang(f);
                    const url = await subtitleFileToUrl(f);
                    setSubTracks(prev => [...prev.filter(t => t.lang !== lang), { lang, label: lang === 'ar' ? 'العربية' : 'English', url }]);
                    applySub(lang);
                  }} />
              </label>
            </div>

            <div className="pt-3 border-t border-white/10 space-y-2">
              <p className="text-white/60 text-xs font-bold">مصادر هذه الحلقة</p>
              {sourceError && <p className="text-[11px] text-red-300" role="alert">{sourceError}</p>}
              <input value={directUrl} onChange={e => setDirectUrl(e.target.value)} dir="ltr" placeholder="https://example.com/episode.m3u8"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
              <input value={subDraft.ar} onChange={e => setSubDraft(d => ({ ...d, ar: e.target.value }))} dir="ltr" placeholder="ترجمة عربية .vtt"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
              <input value={subDraft.en} onChange={e => setSubDraft(d => ({ ...d, en: e.target.value }))} dir="ltr" placeholder="English subtitles .vtt"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none" />
              <button onClick={saveEpisodeSources} className="w-full py-2 rounded-lg text-white text-[11px] font-bold" style={{ background: ACCENT }}>حفظ وتشغيل</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Episode grid ── */}
      <AnimatePresence>
        {showEpisodes && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className={`${fullscreen ? 'absolute inset-x-0 bottom-0 z-40 max-h-[60vh] overflow-y-auto bg-black/95' : 'border-t border-white/10'} overflow-hidden`} dir="rtl">
            <div className="px-4 py-3">
              <div className="flex items-center justify-between mb-3">
                <button onClick={() => setShowEpisodes(false)} className="text-white/50 hover:text-white"><X size={14} /></button>
                <div className="flex items-center gap-2 text-right">
                  <button
                    type="button"
                    onClick={() => loadEpisodes({ force: true })}
                    disabled={refreshingEps || loadingEps}
                    aria-label="تحديث قائمة الحلقات"
                    title="تحديث قائمة الحلقات"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/70 disabled:opacity-40"
                  >
                    <RefreshCw size={13} className={refreshingEps ? 'animate-spin' : ''} />
                  </button>
                  <div>
                    <p className="text-sm text-white font-black">قائمة الحلقات</p>
                    <p className="text-[10px] text-white/55">
                      {loadingEps ? 'جاري التحميل...' : `${episodeList.length || epCount} حلقة · ${watchedEps.length} مشاهدة`}
                      {refreshingEps ? ' · يجري التحديث' : ''}
                    </p>
                  </div>
                </div>
              </div>
              {!loadingEps && epCount > 0 && (
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.round(watchedEps.length / epCount * 100))}%`, background: ACCENT }} />
                </div>
              )}
              <EpisodeGrid
                episodeList={episodeList}
                totalEpisodes={totalEpisodes}
                currentEpisode={episode}
                watchedEps={watchedEps}
                loadingEps={loadingEps}
                episodesError={episodesError}
                refreshingEps={refreshingEps}
                onRetry={() => loadEpisodes({ force: true })}
                completed={['Finished Airing', 'Finished', 'Complete', 'Completed', 'مكتمل'].includes(workStatus)}
                onSelect={changeEpisode}
                onToggleWatched={epId => setWatchedEps(prev => {
                  const next = prev.includes(epId) ? prev.filter(id => id !== epId) : [...prev, epId];
                  saveW(malId, next);
                  return next;
                })}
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