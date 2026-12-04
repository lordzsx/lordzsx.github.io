/**
 * VideoPlayer — Nova Engine v3.0
 * Real HLS/MP4 playback with purple UI identity
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import Hls from 'hls.js';
import { base44 } from '@/api/base44Client';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Settings, Monitor, Play, Pause, SkipBack, SkipForward,
  Volume2, VolumeX, Maximize, Minimize, RefreshCw, AlertCircle,
  ChevronDown, List, X, Sparkles, Languages
} from 'lucide-react';
import { addToActivityLog } from '../pages/ActivityLog';
import { getSection } from '../lib/storage';
import EpisodeGrid from './EpisodeGrid';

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
const loadW = id => { try { return JSON.parse(localStorage.getItem(wKey(id)) || '[]'); } catch { return []; } };
const saveW = (id, arr) => localStorage.setItem(wKey(id), JSON.stringify(arr));

const pKey  = (id, ep) => `zord_pos_${id}_${ep}`;
const loadP = (id, ep) => { try { return parseFloat(localStorage.getItem(pKey(id, ep)) || '0'); } catch { return 0; } };
const saveP = (id, ep, t) => localStorage.setItem(pKey(id, ep), String(t));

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
export default function VideoPlayer({ malId, animeTitle, totalEpisodes, episodeDuration, onBack }) {
  const videoRef      = useRef(null);
  const hlsRef        = useRef(null);
  const containerRef  = useRef(null);
  const saveTimerRef  = useRef(null);
  const hideUiTimer   = useRef(null);
  const historyIdRef  = useRef(null);

  // Episode state
  const [episode, setEpisode]         = useState(1);
  const [episodeList, setEpisodeList] = useState([]);
  const [loadingEps, setLoadingEps]   = useState(true);
  const [watchedEps, setWatchedEps]   = useState(() => loadW(malId));

  // Playback state
  const [srcIdx, setSrcIdx]           = useState(0);
  const [videoUrl, setVideoUrl]       = useState(null);   // resolved m3u8/mp4
  const [loadingVideo, setLoadingVideo] = useState(true);
  const [allFailed, setAllFailed]     = useState(false);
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
  const [showEpisodes, setShowEpisodes] = useState(false);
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
  const [autoPlay] = useState(() => localStorage.getItem('zord_autoplay') !== 'false');

  const epCount  = episodeList.length || totalEpisodes || 0;
  const canNext  = epCount > 0 && episode < epCount;
  const canPrev  = episode > 1;

  // ── Fetch episode list ────────────────────────────────────────────────────
  useEffect(() => {
    if (!malId) return;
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
          if (hasNext) await new Promise(r => setTimeout(r, 400));
        } catch { hasNext = false; }
      }
      if (!cancelled) { setEpisodeList(all); setLoadingEps(false); }
    })();
    return () => { cancelled = true; };
  }, [malId]);

  // ── Load watch history ────────────────────────────────────────────────────
  useEffect(() => {
    if (!malId) return;
    base44.entities.WatchHistory.filter({ malId })
      .then(results => {
        if (results[0]) {
          historyIdRef.current = results[0].id;
          setEpisode(results[0].episodeNumber || 1);
        }
      }).catch(() => {});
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
    setVideoUrl(null);
    setPlaying(false);
    setHlsSubs([]);

    // Saved subtitle files for this episode (Arabic + English)
    const savedSubs = loadSubs(malId, ep);
    setSubTracks(savedSubs);
    setSubDraft({
      ar: savedSubs.find(t => t.lang === 'ar')?.url || '',
      en: savedSubs.find(t => t.lang === 'en')?.url || '',
    });

    // A direct stream the user attached to this episode wins over every embed
    const savedDirect = localStorage.getItem(directKey(malId, ep)) || '';
    setDirectUrl(savedDirect);
    if (savedDirect) {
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
  }, [malId, animeTitle]);

  useEffect(() => {
    if (episode) resolveVideo(episode, 0);
  }, [episode, malId]);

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
    if (!fullscreen) containerRef.current?.requestFullscreen?.();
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
    localStorage.setItem('zord_sub_lang', lang);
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
    localStorage.setItem(directKey(malId, episode), directUrl.trim());
    const list = [];
    if (subDraft.ar.trim()) list.push({ lang: 'ar', label: 'العربية', url: subDraft.ar.trim() });
    if (subDraft.en.trim()) list.push({ lang: 'en', label: 'English', url: subDraft.en.trim() });
    localStorage.setItem(subsKey(malId, episode), JSON.stringify(list));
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
    const v = videoRef.current;
    if (v) { saveP(malId, episode, v.currentTime); v.pause(); }
    markWatched(episode);
    setAutoNextCountdown(null);
    setShowEpisodes(false);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setQualities([]);
    setEpisode(ep);
    addToActivityLog({ id: `anime_${malId}_ep_${ep}`, title: `${animeTitle} — الحلقة ${ep}`, section: 'anime', malId });
  }, [malId, episode, animeTitle, markWatched]);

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

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="bg-black rounded-2xl overflow-hidden border border-white/5" dir="ltr">

      {/* ── Video / Embed container ── */}
      <div
        ref={containerRef}
        className="relative bg-black aspect-video select-none"
        onClick={touchUi}
        onMouseMove={touchUi}
        onTouchStart={touchUi}
      >
        {/* Loading state */}
        {loadingVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-10 gap-3">
            <div className="w-10 h-10 rounded-full border-2 border-purple-500/30 border-t-purple-500 animate-spin" />
            <p className="text-white/40 text-xs">جاري تحميل الحلقة...</p>
          </div>
        )}

        {/* All-failed state */}
        {allFailed && !loadingVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black z-10 gap-4">
            <AlertCircle size={40} className="text-purple-400/60" />
            <p className="text-white/70 text-sm font-bold">لا يوجد مصدر تشغيل لهذه الحلقة داخل التطبيق</p>
            <p className="text-white/40 text-xs text-center px-6">شاهدها على المنصات الرسمية من صفحة العمل، أو أضف رابطاً مباشراً للحلقة من قائمة الحلقات.</p>
            <div className="flex gap-2">
              <button
                onClick={() => resolveVideo(episode, 0)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold"
              >
                <RefreshCw size={12} /> إعادة المحاولة
              </button>
              <button
                onClick={() => setShowEpisodes(true)}
                className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold"
              >
                اختيار سيرفر يدوياً
              </button>
            </div>
          </div>
        )}

        {/* Embed iframe (vidsrc-family) */}
        {!loadingVideo && !allFailed && videoUrl?.type === 'embed' && (
          <iframe
            key={`${videoUrl.url}-${episode}`}
            src={videoUrl.url}
            className="absolute inset-0 w-full h-full"
            allowFullScreen
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            referrerPolicy="no-referrer"
          />
        )}

        {/* Native video element (HLS / MP4) */}
        {/* Subtitle look from Settings (size / colour / background) */}
        <style>{(() => {
          let size = 'متوسط', color = '#ffffff', bg = true;
          try {
            size = localStorage.getItem('zord_sub_size') || size;
            color = localStorage.getItem('zord_sub_color') || color;
            bg = localStorage.getItem('zord_sub_bg') !== 'false';
          } catch { /* ignore */ }
          const px = { 'صغير': 16, 'متوسط': 22, 'كبير': 28, 'كبير جداً': 34 }[size] || 22;
          const safe = /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#ffffff';
          return `video::cue{font-size:${px}px;color:${safe};background:${bg ? 'rgba(0,0,0,0.75)' : 'transparent'};font-family:Cairo,sans-serif}`;
        })()}</style>
        <video
          ref={videoRef}
          className={`absolute inset-0 w-full h-full ${videoUrl?.type === 'embed' ? 'hidden' : 'block'}`}
          playsInline
          onClick={togglePlay}
        >
          {subTracks.map(t => (
            <track
              key={`${t.lang}-${t.url}`}
              kind="subtitles"
              src={t.url}
              srcLang={t.lang}
              label={t.label}
              default={t.lang === 'ar'}
            />
          ))}
        </video>

        {/* ── Overlay UI (only for native video) ── */}
        {videoUrl?.type !== 'embed' && (
          <AnimatePresence>
            {showUi && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="absolute inset-0 flex flex-col justify-between pointer-events-none"
              >
                {/* Top gradient */}
                <div className="h-20 bg-gradient-to-b from-black/80 to-transparent" />
                {/* Bottom gradient */}
                <div className="h-32 bg-gradient-to-t from-black/90 to-transparent" />
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {/* Auto-next countdown */}
        <AnimatePresence>
          {autoNextCountdown !== null && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="absolute bottom-20 right-4 flex items-center gap-3 bg-black/90 rounded-2xl px-4 py-3 border border-purple-500/30 z-20"
            >
              <div className="relative w-9 h-9">
                <svg className="absolute inset-0 -rotate-90" viewBox="0 0 36 36">
                  <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(147,51,234,0.2)" strokeWidth="3" />
                  <circle cx="18" cy="18" r="15" fill="none" stroke="#9333ea" strokeWidth="3"
                    strokeDasharray={`${2 * Math.PI * 15}`}
                    strokeDashoffset={`${2 * Math.PI * 15 * (autoNextCountdown / AUTO_NEXT_SEC)}`}
                    style={{ transition: 'stroke-dashoffset 1s linear' }}
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-white">{autoNextCountdown}</span>
              </div>
              <div dir="rtl">
                <p className="text-white text-[11px] font-bold">الحلقة {episode + 1} قادمة</p>
              </div>
              <button onClick={() => setAutoNextCountdown(null)} className="text-white/50 hover:text-white"><X size={13} /></button>
              <button onClick={() => { setAutoNextCountdown(null); changeEpisode(episode + 1); }}
                className="px-3 py-1.5 rounded-xl bg-purple-600 text-white text-[10px] font-bold">
                الآن
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Top Bar (always visible) ── */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#0a0a0a] border-b border-white/5" dir="rtl">
        {/* Back + Title */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {onBack && (
            <button onClick={onBack} className="text-white/60 hover:text-white flex-shrink-0">
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="min-w-0">
            <p className="text-white text-sm font-bold line-clamp-1">{animeTitle}</p>
            <p className="text-white/40 text-[10px]">الحلقة {episode}{episodeList[episode - 1]?.title ? ` — ${episodeList[episode - 1].title}` : ''}</p>
          </div>
        </div>

        {/* Nova + Settings + Cast */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-600 text-white text-xs font-bold">
            <Sparkles size={11} /> Nova
          </button>
          <button
            onClick={() => setShowSettings(s => !s)}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${showSettings ? 'bg-purple-600/30 text-purple-400' : 'text-white/50 hover:text-white'}`}
          >
            <Settings size={15} />
          </button>
          <button className="w-8 h-8 rounded-full flex items-center justify-center text-white/50 hover:text-white">
            <Monitor size={15} />
          </button>
        </div>
      </div>

      {/* ── Controls Bar (for embed mode) ── */}
      <div className="bg-[#0a0a0a] px-4 py-3 space-y-3" dir="rtl">

        {/* Progress bar (native video only) */}
        {videoUrl?.type !== 'embed' && (
          <div className="flex items-center gap-3">
            <span className="text-white/50 text-[11px] font-mono w-10 text-right">{fmt(currentTime)}</span>
            <div
              className="flex-1 h-1 bg-white/10 rounded-full cursor-pointer relative group"
              onClick={handleProgressClick}
            >
              <div
                className="h-full bg-purple-500 rounded-full relative"
                style={{ width: `${progress}%` }}
              >
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-purple-400 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg" />
              </div>
            </div>
            <span className="text-white/50 text-[11px] font-mono w-10">{fmt(duration)}</span>
          </div>
        )}

        {/* Buttons row */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Play controls (native only) */}
          {videoUrl?.type !== 'embed' ? (
            <>
              <button onClick={() => seek(-10)} className="text-purple-400 hover:text-purple-300 flex flex-col items-center">
                <SkipBack size={20} />
              </button>
              <button onClick={togglePlay} className="text-purple-500 hover:text-purple-400">
                {playing ? <Pause size={28} /> : <Play size={28} />}
              </button>
              <button onClick={() => seek(10)} className="text-purple-400 hover:text-purple-300">
                <SkipForward size={20} />
              </button>

              {/* Volume */}
              <div className="flex items-center gap-1.5 ml-1">
                <button onClick={toggleMute} className="text-white/50 hover:text-white">
                  {muted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                <input
                  type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume}
                  onChange={e => setVol(parseFloat(e.target.value))}
                  className="w-16 h-1 accent-purple-500 cursor-pointer"
                />
              </div>
            </>
          ) : (
            /* Embed mode — show episode nav only */
            <div className="flex items-center gap-2">
              <button
                onClick={() => canPrev && changeEpisode(episode - 1)}
                disabled={!canPrev}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs font-bold disabled:opacity-30"
              >
                ← السابقة
              </button>
              <span className="text-white/40 text-xs">{episode} / {epCount || '?'}</span>
              <button
                onClick={() => canNext && changeEpisode(episode + 1)}
                disabled={!canNext}
                className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-bold disabled:opacity-30"
              >
                التالية →
              </button>
            </div>
          )}

          {/* Right-side controls */}
          <div className="mr-auto flex flex-wrap items-center justify-end gap-2">
            {/* Subtitle language — Arabic first, English switchable */}
            {videoUrl?.type !== 'embed' ? (
              <select
                value={activeSub}
                onChange={e => applySub(e.target.value)}
                className="bg-white/10 text-white text-[10px] rounded-lg px-2 py-1 border-0 outline-none cursor-pointer"
                title="الترجمة"
              >
                <option value="ar" className="bg-[#1a1a1a]">ترجمة: العربية</option>
                <option value="en" className="bg-[#1a1a1a]">Subtitle: English</option>
                <option value="off" className="bg-[#1a1a1a]">بدون ترجمة</option>
              </select>
            ) : (
              <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 text-white/45 text-[9.5px] font-bold">
                <Languages size={10} /> الترجمة داخل المشغل
              </span>
            )}

            {/* Source selector */}
            <select
              value={currentSrcKey}
              onChange={e => {
                const idx = EMBED_SOURCES.findIndex(s => s.key === e.target.value);
                if (idx >= 0) resolveVideo(episode, idx);
              }}
              className="bg-white/10 text-white text-[10px] rounded-lg px-2 py-1 border-0 outline-none cursor-pointer"
            >
              {EMBED_SOURCES.map(s => (
                <option key={s.key} value={s.key} className="bg-[#1a1a1a]">{s.label}</option>
              ))}
            </select>

            {/* Speed (native only) */}
            {videoUrl?.type !== 'embed' && (
              <select
                value={speed}
                onChange={e => setPlaybackSpeed(parseFloat(e.target.value))}
                className="bg-white/10 text-white text-[10px] rounded-lg px-2 py-1 border-0 outline-none cursor-pointer"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map(s => (
                  <option key={s} value={s} className="bg-[#1a1a1a]">{s}x</option>
                ))}
              </select>
            )}

            {/* Quality (native HLS only) */}
            {qualities.length > 1 && (
              <select
                value={quality}
                onChange={e => setQualityLevel(parseInt(e.target.value))}
                className="bg-white/10 text-white text-[10px] rounded-lg px-2 py-1 border-0 outline-none cursor-pointer"
              >
                {qualities.map(q => (
                  <option key={q.id} value={q.id} className="bg-[#1a1a1a]">{q.label}</option>
                ))}
              </select>
            )}

            {/* Episodes button */}
            <button
              onClick={() => setShowEpisodes(s => !s)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 text-white/70 text-[10px] font-bold hover:bg-white/15"
            >
              <List size={11} /> الحلقات
            </button>

            {/* Fullscreen (native only) */}
            {videoUrl?.type !== 'embed' && (
              <button onClick={toggleFullscreen} className="text-white/50 hover:text-white">
                {fullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Settings Panel ── */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="bg-[#0f0f0f] border-t border-white/5 px-4 py-4 overflow-hidden"
            dir="rtl"
          >
            <div className="flex items-center justify-between mb-4">
              <p className="text-white text-xs font-bold">إعدادات المشغل</p>
              <button onClick={() => setShowSettings(false)} className="text-white/40 hover:text-white"><X size={13} /></button>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-white/50 text-xs">تشغيل تلقائي للتالية</p>
              <button
                onClick={() => {
                  const next = localStorage.getItem('zord_autoplay') !== 'false' ? 'false' : 'true';
                  localStorage.setItem('zord_autoplay', next);
                }}
                className={`w-10 h-5 rounded-full relative transition-colors ${localStorage.getItem('zord_autoplay') !== 'false' ? 'bg-purple-600' : 'bg-white/20'}`}
              >
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${localStorage.getItem('zord_autoplay') !== 'false' ? 'left-5' : 'left-0.5'}`} />
              </button>
            </div>

            {/* Per-episode stream + subtitle files */}
            <div className="mt-4 pt-4 border-t border-white/5 space-y-2">
              <p className="text-white/60 text-xs font-bold">مصادر هذه الحلقة</p>

              <input
                value={directUrl}
                onChange={e => setDirectUrl(e.target.value)}
                dir="ltr"
                placeholder="https://example.com/episode.m3u8"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none focus:border-purple-500/50"
              />
              <p className="text-white/35 text-[9.5px]">رابط بث مباشر (m3u8 / mp4) — يُستخدم قبل أي سيرفر آخر</p>

              <input
                value={subDraft.ar}
                onChange={e => setSubDraft(d => ({ ...d, ar: e.target.value }))}
                dir="ltr"
                placeholder="https://example.com/ar.vtt"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none focus:border-purple-500/50"
              />
              <input
                value={subDraft.en}
                onChange={e => setSubDraft(d => ({ ...d, en: e.target.value }))}
                dir="ltr"
                placeholder="https://example.com/en.vtt"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-white placeholder:text-white/25 outline-none focus:border-purple-500/50"
              />
              <p className="text-white/35 text-[9.5px]">ملفات الترجمة (VTT) — العربية هي الافتراضية عند التشغيل</p>

              <button
                onClick={saveEpisodeSources}
                className="w-full py-2 rounded-lg bg-purple-600 text-white text-[11px] font-bold active:scale-[0.99]"
              >
                حفظ وتشغيل
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Episode Grid ── */}
      <AnimatePresence>
        {showEpisodes && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="border-t border-white/5 overflow-hidden"
            dir="rtl"
          >
            <div className="px-4 py-3">
              <div className="flex items-center justify-between mb-3">
                <button onClick={() => setShowEpisodes(false)} className="text-white/40 hover:text-white"><X size={13} /></button>
                <p className="text-xs text-white/50 font-bold">{loadingEps ? 'جاري التحميل...' : `${epCount} حلقة`}</p>
              </div>
              <EpisodeGrid
                episodeList={episodeList}
                totalEpisodes={totalEpisodes}
                currentEpisode={episode}
                watchedEps={watchedEps}
                loadingEps={loadingEps}
                malId={malId}
                onSelect={changeEpisode}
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