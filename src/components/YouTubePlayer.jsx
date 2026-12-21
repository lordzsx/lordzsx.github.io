/**
 * YouTubePlayer — the in-app player for official, free episodes.
 *
 * The video streams from YouTube's own embedded player (youtube-nocookie), so
 * the app still stores and proxies nothing. The header keeps a way out to
 * youtube.com in case a channel disabled embedding for a specific episode, and
 * the strip below lets the user jump to any episode of the series.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  X, ExternalLink, ChevronLeft, ChevronRight, Check, CheckCheck, Languages,
} from 'lucide-react';
import { getMarks, toggleMark, MARKS_EVENT } from '../lib/readMarks';
import { useLang } from '../lib/i18n';

/** Watched episodes for a work, kept in sync with the rest of the app. */
function useWatched(malId) {
  const [watched, setWatched] = useState(() => (malId ? getMarks('anime', malId) : new Set()));
  useEffect(() => {
    if (!malId) { setWatched(new Set()); return; }
    const sync = () => setWatched(getMarks('anime', malId));
    sync();
    const onMarks = (e) => {
      if (e.detail?.type === 'anime' && String(e.detail.malId) === String(malId)) sync();
    };
    const onStorage = (e) => { if (!e.key || e.key.includes(String(malId))) sync(); };
    window.addEventListener(MARKS_EVENT, onMarks);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(MARKS_EVENT, onMarks);
      window.removeEventListener('storage', onStorage);
    };
  }, [malId]);
  return watched;
}

export default function YouTubePlayer({
  episodes = [], index = 0, onIndex, onClose, title = '', channel = '', malId, ccLang = 'ar',
}) {
  const { t, dir, lang } = useLang();
  const [i, setI] = useState(Math.max(0, Math.min(index, episodes.length - 1)));
  useEffect(() => { setI(Math.max(0, Math.min(index, episodes.length - 1))); }, [index, episodes.length]);

  const ep = episodes[i] || null;
  const watched = useWatched(malId ? String(malId) : null);

  const embed = useMemo(() => {
    if (!ep?.videoId) return '';
    const p = new URLSearchParams({
      autoplay: '1',
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      hl: lang === 'en' ? 'en' : 'ar',
      ...(ccLang === 'off' ? {} : { cc_load_policy: '1', cc_lang_pref: ccLang }),
    });
    return `https://www.youtube-nocookie.com/embed/${ep.videoId}?${p.toString()}`;
  }, [ep?.videoId, ccLang, lang]);

  const go = (n) => {
    const next = Math.max(0, Math.min(n, episodes.length - 1));
    if (next === i) return;
    setI(next);
    onIndex?.(next);
  };

  const toggleWatched = () => {
    if (!ep || !malId) return;
    toggleMark('anime', String(malId), ep.n);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowLeft') go(i + 1);
      if (e.key === 'ArrowRight') go(i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!ep) return null;

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-black" dir={dir}>
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2.5 bg-black/90" style={{ paddingTop: 'var(--safe-top)' }}>
        <button onClick={onClose} aria-label={t('youtubePlayer.close')} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white flex-shrink-0">
          <X size={18} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-white text-sm font-black truncate" dir="auto">{title}</p>
          <p className="text-white/45 text-[10px] truncate">
            {channel} · {t('youtubePlayer.episode', { n: ep.n })}
            <span className="inline-flex items-center gap-0.5 mr-1 text-emerald-400/80">
              <Languages size={9} /> EN/AR
            </span>
          </p>
        </div>
        <a href={`https://www.youtube.com/watch?v=${ep.videoId}`} target="_blank" rel="noopener noreferrer"
          className="h-9 px-2.5 rounded-full bg-white/10 text-white flex items-center gap-1 text-[10px] font-bold flex-shrink-0">
          <ExternalLink size={13} /> YouTube
        </a>
      </div>

      {/* Player */}
      <div className="flex-1 min-h-0 flex items-center justify-center bg-black">
        <iframe
          key={embed}
          src={embed}
          title={`${title} — ${ep.n}`}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>

      {/* Controls + episode strip */}
      <div className="bg-black/95 border-t border-white/10 px-3 pt-2 pb-3" style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}>
        <div className="flex items-center gap-2 mb-2">
          <button onClick={() => go(i - 1)} disabled={i === 0}
            className="h-9 px-3 rounded-full bg-white/10 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-30">
            <ChevronRight size={14} /> {t('youtubePlayer.previous')}
          </button>
          <button onClick={toggleWatched}
            className={`h-9 px-3 rounded-full text-[11px] font-bold flex items-center gap-1 ${watched.has(Number(ep.n)) ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-white/10 text-white/75'}`}>
            {watched.has(Number(ep.n)) ? <CheckCheck size={14} /> : <Check size={14} />}
            {watched.has(Number(ep.n)) ? t('youtubePlayer.watched') : t('youtubePlayer.markWatched')}
          </button>
          <span className="flex-1" />
          <span className="text-white/40 text-[10px] font-bold tabular-nums" dir="ltr">{i + 1} / {episodes.length}</span>
          <button onClick={() => go(i + 1)} disabled={i >= episodes.length - 1}
            className="h-9 px-3 rounded-full bg-white text-black text-[11px] font-black flex items-center gap-1 disabled:opacity-30">
            {t('youtubePlayer.next')} <ChevronLeft size={14} />
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1" dir="ltr">
          {episodes.map((e, n) => (
            <button key={e.videoId} onClick={() => go(n)}
              className={`relative flex-shrink-0 w-16 h-9 rounded-lg text-[11px] font-black tabular-nums transition-all ${
                n === i ? 'bg-neon text-primary-foreground' : 'bg-white/10 text-white/65'
              }`}>
              {e.n}
              {watched.has(Number(e.n)) && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-black flex items-center justify-center">
                  <Check size={8} strokeWidth={4} />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
