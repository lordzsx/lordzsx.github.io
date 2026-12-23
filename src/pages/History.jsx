import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History as HistoryIcon, Play, BookOpen, X, ArrowLeft } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { useAuth } from '@/lib/AuthContext';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { getContinue, removeContinue, hydrateContinueFromCloud, CONTINUE_EVENT } from '@/lib/continueStore';
import { formatRelativeTime } from '@/lib/relativeTime';

const HISTORY_LIMIT = 30;

function openPath(item) {
  const n = encodeURIComponent(String(item.number || 1));
  return item.unit === 'chapter' ? `/read/${item.malId}/${n}` : `/watch/${item.malId}/${n}`;
}

function progressOf(item) {
  if (item.unit === 'chapter') {
    if (item.pages) return Math.min(100, Math.round(((Number(item.page) || 0) + 1) / Number(item.pages) * 100));
    return null;
  }
  if (item.duration) return Math.min(100, Math.round((Number(item.time) || 0) / Number(item.duration) * 100));
  return null;
}

function HistoryCard({ item, lang, onOpen, onRemove, t }) {
  const isManga = item.unit === 'chapter';
  const pct = progressOf(item);
  const unitLabel = isManga
    ? t('history.chapter', { n: item.number || 1 })
    : t('history.episode', { n: item.number || 1 });
  return (
    <article className="group relative min-w-0">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full text-start active:scale-[0.98] transition-transform"
      >
        <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-muted/30">
          {item.imageUrl
            ? <img loading="lazy" decoding="async" src={item.imageUrl} alt="" className="zord-card-art h-full w-full object-cover" />
            : <div className="grid h-full w-full place-items-center text-3xl font-black text-white/20">{String(item.title || '?').charAt(0)}</div>}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
          <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/65 px-1.5 py-1 text-[9px] font-black text-white backdrop-blur-md">
            {isManga ? <BookOpen size={10} /> : <Play size={10} fill="currentColor" />}
            {isManga ? t('history.manga') : t('history.anime')}
          </span>
          <div className="absolute inset-x-2 bottom-2">
            <span className="block truncate text-[10.5px] font-black text-white/90">{unitLabel}</span>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
                <span className="block h-full rounded-full" style={{ width: `${Math.max(3, pct ?? 0)}%`, background: isManga ? '#DC143C' : '#8B5CF6' }} />
              </span>
              <span className="text-[9.5px] font-black tabular-nums text-white/75">{pct == null ? '•' : `${pct}%`}</span>
            </div>
          </div>
        </div>
        <p className="mt-1.5 line-clamp-2 text-[11.5px] font-bold leading-snug text-foreground" dir="auto">{item.title}</p>
        <p className="mt-0.5 truncate text-[9.5px] font-bold text-muted-foreground/70">
          {formatRelativeTime(item.at, lang) || t('history.recent')}
        </p>
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('continue.remove')}
        className="absolute end-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full border border-white/10 bg-black/65 text-white/65 backdrop-blur-md transition-colors hover:text-white active:scale-90"
      >
        <X size={11} />
      </button>
    </article>
  );
}

export default function History() {
  const navigate = useNavigate();
  const { t, lang, dir } = useLang();
  const { user } = useAuth();
  const [items, setItems] = useState(() => getContinue());
  useScrollRestoration('history');

  useEffect(() => {
    let alive = true;
    const refresh = () => { if (alive) setItems(getContinue()); };
    window.addEventListener(CONTINUE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    hydrateContinueFromCloud().then(refresh).catch(refresh);
    return () => {
      alive = false;
      window.removeEventListener(CONTINUE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [user?.id]);

  const { anime, manga } = useMemo(() => {
    const all = items.filter(Boolean);
    return {
      anime: all.filter((it) => it.type === 'anime' && it.unit !== 'chapter').slice(0, HISTORY_LIMIT),
      manga: all.filter((it) => it.type === 'manga' || it.unit === 'chapter').slice(0, HISTORY_LIMIT),
    };
  }, [items]);

  const total = anime.length + manga.length;

  return (
    <div className="page-x mx-auto w-full max-w-[1280px] py-4 pb-28 lg:py-6 lg:pb-10" dir={dir}>
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0b0b0d] p-4 sm:p-6">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_130%_at_100%_0%,rgb(var(--neon-rgb)/.18),transparent_58%)]" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-lg font-black text-white">
              <HistoryIcon size={20} style={{ color: 'rgb(var(--neon-rgb))' }} /> {t('history.title')}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/50">{t('history.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label={t('videoPlayer.back')}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.05] text-white/60 active:scale-95"
          >
            <ArrowLeft size={17} className={dir === 'ltr' ? 'rotate-180' : ''} />
          </button>
        </div>
        <div className="relative mt-4 flex flex-wrap gap-2">
          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-black text-white/70">
            {t('history.animeCount', { n: anime.length })}
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-black text-white/70">
            {t('history.mangaCount', { n: manga.length })}
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-black text-white/45">
            {t('history.limit', { n: HISTORY_LIMIT })}
          </span>
        </div>
      </div>

      {!total ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-white/[0.025] px-6 py-14 text-center">
          <HistoryIcon size={34} className="text-white/15" />
          <p className="mt-3 text-sm font-black text-white/75">{t('history.empty')}</p>
          <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-white/40">{t('history.emptyHint')}</p>
          <button
            type="button"
            onClick={() => navigate('/discover')}
            className="mt-4 rounded-xl px-4 py-2 text-[11px] font-black text-black active:scale-95"
            style={{ background: 'rgb(var(--neon-rgb))' }}
          >
            {t('history.browse')}
          </button>
        </div>
      ) : (
        <>
          {anime.length > 0 && (
            <section className="mt-5">
              <div className="mb-2.5 flex items-center gap-2">
                <Play size={14} fill="currentColor" className="text-primary" />
                <h2 className="text-sm font-black text-white">{t('continue.watchingAnime')}</h2>
                <span className="text-[10px] font-bold text-white/35">{anime.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {anime.map((item) => (
                  <HistoryCard key={item.key || `${item.type}:${item.malId}`} item={item} lang={lang}
                    t={t} onOpen={() => navigate(openPath(item))}
                    onRemove={() => removeContinue(item.key || `${item.type}:${item.malId}`)} />
                ))}
              </div>
            </section>
          )}
          {manga.length > 0 && (
            <section className="mt-7">
              <div className="mb-2.5 flex items-center gap-2">
                <BookOpen size={14} className="text-[#DC143C]" />
                <h2 className="text-sm font-black text-white">{t('continue.readingManga')}</h2>
                <span className="text-[10px] font-bold text-white/35">{manga.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {manga.map((item) => (
                  <HistoryCard key={item.key || `${item.type}:${item.malId}`} item={item} lang={lang}
                    t={t} onOpen={() => navigate(openPath(item))}
                    onRemove={() => removeContinue(item.key || `${item.type}:${item.malId}`)} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
