import PageHead from '@/components/PageHead';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History as HistoryIcon, Play, BookOpen, BookOpenText, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { useAuth } from '@/lib/AuthContext';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { getContinue, removeContinue, hydrateContinueFromCloud, CONTINUE_EVENT } from '@/lib/continueStore';
import { formatRelativeTime } from '@/lib/relativeTime';
import Volume, { VolumeText } from '@/components/media/Volume';

const HISTORY_LIMIT = 30;

function openPath(item) {
  if (item.unit === 'novel') return `/novel/${encodeURIComponent(item.malId)}/${item.book}`;
  const n = encodeURIComponent(String(item.number || 1));
  return item.unit === 'chapter' ? `/read/${item.malId}/${n}` : `/watch/${item.malId}/${n}`;
}

function progressOf(item) {
  if (item.unit === 'novel') return Math.round(Number(item.pct) || 0);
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
  const unitLabel = item.unit === 'novel'
    ? `${pct}%`
    : isManga
    ? t('history.chapter', { n: item.number || 1 })
    : t('history.episode', { n: item.number || 1 });
  return (
    <article className="vol-card relative min-w-0">
      <button type="button" onClick={onOpen} className="vol-press block w-full text-start">
        <Volume image={item.imageUrl} title={item.title} main={unitLabel} progress={pct} />
        <VolumeText title={item.title} meta={formatRelativeTime(item.at, lang) || t('history.recent')} />
      </button>
      <button type="button" onClick={onRemove} aria-label={t('continue.remove')} className="vol-btn">
        <span><X size={13} /></span>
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

  const { anime, manga, novels } = useMemo(() => {
    const all = items.filter(Boolean);
    return {
      anime: all.filter((it) => it.type === 'anime' && it.unit !== 'chapter').slice(0, HISTORY_LIMIT),
      manga: all.filter((it) => it.unit !== 'novel' && (it.type === 'manga' || it.unit === 'chapter')).slice(0, HISTORY_LIMIT),
      novels: all.filter((it) => it.unit === 'novel').slice(0, HISTORY_LIMIT),
    };
  }, [items]);

  const total = anime.length + manga.length + novels.length;

  return (
    <div className="page-x mx-auto w-full max-w-[1280px] py-4 pb-28 lg:py-6 lg:pb-10" dir={dir}>
      <PageHead
        title={t('history.title')}
        note={t('history.subtitle')}
        side={<span className="page-count">{[t('history.animeCount', { n: anime.length }), t('history.mangaCount', { n: manga.length }), t('history.novelCount', { n: novels.length })].join(lang === 'en' ? ', ' : '، ')}</span>}
      />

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
          {novels.length > 0 && (
            <section className="mt-7">
              <div className="mb-2.5 flex items-center gap-2">
                <BookOpenText size={14} className="text-primary" />
                <h2 className="text-sm font-black text-white">{t('continue.readingNovels')}</h2>
                <span className="text-[10px] font-bold text-white/35">{novels.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {novels.map((item) => (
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
