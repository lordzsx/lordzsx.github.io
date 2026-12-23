import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Play, BookOpen, History, ChevronLeft } from 'lucide-react';
import { getContinue, removeContinue, hydrateContinueFromCloud, CONTINUE_EVENT } from '@/lib/continueStore';
import { useAuth } from '@/lib/AuthContext';
import { useLang } from '@/lib/i18n';
import { getSection, useLibraryVersion } from '@/lib/storage';
import { detailPathFor } from '@/lib/workId';

function Shelf({ title, icon, items, navigate, onRemove, totalFor }) {
  const { t } = useLang();
  if (!items.length) return null;
  return (
    <section className="mb-6">
      <h3 className="flex items-center gap-1.5 text-base font-black text-foreground mb-2.5">
        {icon} {title}
      </h3>
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {items.slice(0, 12).map(it => {
          const isEpisode = it.unit === 'episode';
          const total = totalFor(it);
          const pagePct = isEpisode
            ? (it.duration ? Math.min(100, (it.time / it.duration) * 100) : 0)
            : (it.pages ? Math.min(100, ((it.page + 1) / it.pages) * 100) : 0);
          const chapterPct = total && Number(total) > 0 && Number.isFinite(Number(it.number))
            ? Math.min(100, (Number(it.number) / Number(total)) * 100)
            : null;
          const pct = chapterPct ?? pagePct;
          const progress = total
            ? t(isEpisode ? 'continue.episodeProgress' : 'continue.chapterProgress', { n: it.number, total })
            : t(isEpisode ? 'home.nextEpisode' : 'continue.chapterNumber', { n: it.number });
          return (
            <div key={`${it.type}:${it.malId}`} className="relative flex-shrink-0 w-[150px]">
              <button
                onClick={() => navigate(detailPathFor(it.type, it.malId))}
                className="block w-full text-start"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl bg-muted">
                  {it.imageUrl && <img decoding="async" src={it.imageUrl} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl" />}
                  {it.imageUrl && <img decoding="async" src={it.imageUrl} alt={it.title} loading="lazy" className="relative h-full w-full object-contain" />}
                  <span className="absolute inset-x-2 bottom-2 flex items-center gap-1 text-[11px] font-black text-white zord-cover-label">
                    {isEpisode ? <Play size={11} fill="currentColor" /> : <BookOpen size={11} />}
                    {progress}
                  </span>
                </div>
                <p className="zord-title mt-1.5 text-xs font-bold text-foreground line-clamp-1" dir="auto">{it.title}</p>
                <span className="mt-1.5 flex items-center gap-2">
                  <span className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <span className="block h-full rounded-full" style={{ width: `${Math.max(3, pct)}%`, background: isEpisode ? '#7c3aed' : '#DC143C' }} />
                  </span>
                  <span className="text-[10px] font-bold text-white/55 tabular-nums">{Math.round(pct)}%</span>
                </span>
              </button>
              <button onClick={() => onRemove(it.key || `${it.type}:${it.malId}`)} aria-label={t('continue.remove')}
                className="absolute top-1.5 start-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white">
                <X size={12} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// "تابع من حيث توقفت" — split by medium and synced to the signed-in account.
export default function ContinueRow() {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const { user } = useAuth();
  const libVersion = useLibraryVersion();
  const [items, setItems] = useState(() => getContinue());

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

  const libraryTotals = useMemo(() => {
    const totals = new Map();
    for (const section of ['anime', 'manga']) {
      for (const item of getSection(section)) {
        const id = String(item.originalId ?? item.malId ?? item.mal_id ?? item.id ?? '').replace(/^mal_/, '');
        const total = section === 'manga'
          ? (item.chapters ?? item.totalChapters)
          : (item.episodes ?? item.totalEpisodes);
        if (id && total != null && total !== '') totals.set(`${section}:${id}`, total);
      }
    }
    return totals;
  }, [libVersion]);

  const totalFor = (it) => (
    it.chaptersTotal ?? it.episodesTotal ?? it.totalChapters ?? it.totalEpisodes
    ?? libraryTotals.get(`${it.type}:${it.malId}`)
  );

  const anime = items.filter(it => it.type === 'anime' && it.unit === 'episode');
  const manga = items.filter(it => it.type === 'manga' && it.unit === 'chapter');
  if (!anime.length && !manga.length) return null;

  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-base font-black text-foreground">
          <History size={15} className="text-primary" /> {t('continue.title')}
        </h2>
        <button
          onClick={() => navigate('/history')}
          className="flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10.5px] font-bold text-white/60 active:scale-95"
        >
          {t('continue.history')} <ChevronLeft size={13} className={dir === 'ltr' ? 'rotate-180' : ''} />
        </button>
      </div>
      <Shelf title={t('continue.watchingAnime')} icon={<Play size={15} fill="currentColor" className="text-primary" />}
        items={anime} navigate={navigate} onRemove={removeContinue} totalFor={totalFor} />
      <Shelf title={t('continue.readingManga')} icon={<BookOpen size={15} className="text-[#DC143C]" />}
        items={manga} navigate={navigate} onRemove={removeContinue} totalFor={totalFor} />
    </div>
  );
}
