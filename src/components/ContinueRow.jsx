import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Play, BookOpen, ChevronLeft } from 'lucide-react';
import { getContinue, removeContinue, hydrateContinueFromCloud, CONTINUE_EVENT } from '@/lib/continueStore';
import { useAuth } from '@/lib/AuthContext';
import { useLang } from '@/lib/i18n';
import { getSection, useLibraryVersion } from '@/lib/storage';
import { detailPathFor } from '@/lib/workId';
import { believableTotal } from '@/lib/cardFacts';
import { VolumeText } from '@/components/media/Volume';
import WorkVolume from '@/components/media/WorkVolume';
import HScrollRow from '@/components/media/HScrollRow';
import SelectMark from '@/components/media/SelectMark';
import { savedWork, useSelectable } from '@/lib/multiSelect';

function ContinueCard({ item, main, progress, onOpen, onRemove }) {
  const { t } = useLang();
  const pick = useSelectable([{ item: savedWork(item), section: item.type }]);
  return (
    <div {...pick.cardProps} data-selected={pick.state === 'all' ? '' : undefined} className="vol-card group relative w-[150px] flex-shrink-0 2xl:w-[172px]">
      <button onClick={(e) => { if (!pick.press(e)) onOpen(); }} className="vol-press block w-full text-start">
        <WorkVolume section={item.type} workId={item.malId} image={item.imageUrl} title={item.title} main={main} progress={progress}>
          <SelectMark pick={pick} />
        </WorkVolume>
        <VolumeText title={item.title} />
      </button>
      {pick.selecting ? null : (
        <button onClick={onRemove} aria-label={t('continue.remove')} className="vol-btn">
          <span><X size={13} /></span>
        </button>
      )}
    </div>
  );
}

function Shelf({ title, icon, items, navigate, onRemove, totalFor, trailing }) {
  const { t } = useLang();
  if (!items.length) return null;
  return (
    <section className="mb-6">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h3 className="section-title flex items-center gap-2">{icon} {title}</h3>
        {trailing}
      </div>
      <HScrollRow>
        {items.slice(0, 12).map(it => {
          const isEpisode = it.unit === 'episode';
          const total = totalFor(it);
          const pagePct = isEpisode
            ? (it.duration ? Math.min(100, (it.time / it.duration) * 100) : 0)
            : (it.pages ? Math.min(100, ((it.page + 1) / it.pages) * 100) : 0);
          const chapterPct = total && Number.isFinite(Number(it.number))
            ? Math.min(100, (Number(it.number) / Number(total)) * 100)
            : null;
          const pct = chapterPct ?? pagePct;
          const progress = total
            ? t(isEpisode ? 'continue.episodeProgress' : 'continue.chapterProgress', { n: it.number, total })
            : t(isEpisode ? 'home.nextEpisode' : 'continue.chapterNumber', { n: it.number });
          return (
            <ContinueCard key={`${it.type}:${it.malId}`} item={it} main={progress} progress={pct}
              onOpen={() => navigate(detailPathFor(it.type, it.malId))}
              onRemove={() => onRemove(it.key || `${it.type}:${it.malId}`)} />
          );
        })}
      </HScrollRow>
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
    refresh();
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

  const totalFor = (it) => believableTotal(
    it.number, it.chaptersTotal, it.episodesTotal, it.totalChapters, it.totalEpisodes,
    libraryTotals.get(`${it.type}:${it.malId}`),
  );

  const anime = items.filter(it => it.type === 'anime' && it.unit === 'episode');
  const manga = items.filter(it => it.type === 'manga' && it.unit === 'chapter');
  if (!anime.length && !manga.length) return null;

  const history = (
    <button type="button" onClick={() => navigate('/history')} className="section-more">
      {t('continue.history')} <ChevronLeft size={14} className={dir === 'ltr' ? 'rotate-180' : ''} />
    </button>
  );

  return (
    <div>
      <Shelf title={t('continue.watchingAnime')} icon={<Play size={15} fill="currentColor" className="text-primary" />}
        trailing={history} items={anime} navigate={navigate} onRemove={removeContinue} totalFor={totalFor} />
      <Shelf title={t('continue.readingManga')} icon={<BookOpen size={15} className="text-primary" />}
        trailing={anime.length ? null : history} items={manga} navigate={navigate} onRemove={removeContinue} totalFor={totalFor} />
    </div>
  );
}
