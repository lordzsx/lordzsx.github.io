import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Play, BookOpen } from 'lucide-react';
import { getContinue, removeContinue, hydrateContinueFromCloud, CONTINUE_EVENT } from '@/lib/continueStore';
import { useAuth } from '@/lib/AuthContext';
import { useLang } from '@/lib/i18n';
import { getSection, useLibraryVersion } from '@/lib/storage';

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
                onClick={() => navigate(isEpisode
                  ? `/watch/${it.malId}/${encodeURIComponent(String(it.number || 1))}`
                  : `/read/${it.malId}/${encodeURIComponent(String(it.number || 1))}`)}
                className="block w-full text-right"
              >
                <div className="relative w-full aspect-[3/4] rounded-2xl overflow-hidden bg-muted">
                  {it.imageUrl && <img decoding="async" src={it.imageUrl} alt="" loading="lazy" className="w-full h-full object-cover" />}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
                  <span className="absolute bottom-2 right-2 left-2 flex items-center gap-1 text-white text-[11px] font-black">
                    {isEpisode ? <Play size={11} fill="currentColor" /> : <BookOpen size={11} />}
                    {progress}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-bold text-foreground line-clamp-1" dir="auto">{it.title}</p>
                <span className="mt-1.5 flex items-center gap-2">
                  <span className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <span className="block h-full rounded-full" style={{ width: `${Math.max(3, pct)}%`, background: isEpisode ? '#7c3aed' : '#DC143C' }} />
                  </span>
                  <span className="text-[10px] font-bold text-white/55 tabular-nums">{Math.round(pct)}%</span>
                </span>
              </button>
              <button onClick={() => onRemove(it.key || `${it.type}:${it.malId}`)} aria-label={t('continue.remove')}
                className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center">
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
  const { t } = useLang();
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
      <Shelf title={t('continue.watchingAnime')} icon={<Play size={15} fill="currentColor" className="text-primary" />}
        items={anime} navigate={navigate} onRemove={removeContinue} totalFor={totalFor} />
      <Shelf title={t('continue.readingManga')} icon={<BookOpen size={15} className="text-[#DC143C]" />}
        items={manga} navigate={navigate} onRemove={removeContinue} totalFor={totalFor} />
    </div>
  );
}
