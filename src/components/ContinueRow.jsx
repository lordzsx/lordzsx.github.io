import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Play, BookOpen, History, ChevronLeft } from 'lucide-react';
import { getContinue, removeContinue, hydrateContinueFromCloud, CONTINUE_EVENT } from '@/lib/continueStore';
import { useAuth } from '@/lib/AuthContext';
import { useLang } from '@/lib/i18n';
import { getSection, useLibraryVersion } from '@/lib/storage';
import { detailPathFor } from '@/lib/workId';
import Volume, { VolumeText } from '@/components/media/Volume';

function Shelf({ title, icon, items, navigate, onRemove, totalFor }) {
  const { t } = useLang();
  if (!items.length) return null;
  return (
    <section className="mb-6">
      <h3 className="flex items-center gap-1.5 text-base font-black text-foreground mb-2.5">
        {icon} {title}
      </h3>
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 pt-1.5 -mx-1 px-1">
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
            <div key={`${it.type}:${it.malId}`} className="vol-card relative w-[150px] flex-shrink-0">
              <button
                onClick={() => navigate(detailPathFor(it.type, it.malId))}
                className="vol-press block w-full text-start"
              >
                <Volume image={it.imageUrl} title={it.title} main={progress} progress={pct} />
                <VolumeText title={it.title} />
              </button>
              <button onClick={() => onRemove(it.key || `${it.type}:${it.malId}`)} aria-label={t('continue.remove')} className="vol-btn">
                <span><X size={13} /></span>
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
