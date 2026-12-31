import WorkThumb from '@/components/media/WorkThumb';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Star } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import PageHead from '../components/PageHead';
import SearchBar from '../components/SearchBar';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { countOf } from '../lib/arCount';
import { useLang } from '../lib/i18n';
import { openRating, useRatings } from '../lib/ratings';
import { averageOf, groupByScore } from '../lib/ratingsCore';
import { detailPathFor } from '../lib/workId';

/** Every work the reader rated, best first, with their notes. */
export default function Rating() {
  const { t, lang, dir } = useLang();
  const navigate = useNavigate();
  useScrollRestoration('ratings');
  const [search, setSearch] = useState('');
  const ratings = useRatings();
  const groups = useMemo(() => groupByScore(ratings), [ratings]);
  const total = groups.reduce((n, [, list]) => n + list.length, 0);
  const q = search.trim().toLowerCase();
  const shown = groups.map(([s, list]) => [s, q ? list.filter((w) => `${w.t} ${w.n}`.toLowerCase().includes(q)) : list]).filter(([, list]) => list.length);
  const average = averageOf(ratings);

  return (
    <div className="page-x pb-28 pt-4 lg:pb-12 lg:pt-6" dir={dir}>
      <PageHead title={t('rating.title')} note={total ? `${countOf(total, 'work', lang)}${average ? ` · ${t('rating.average', { n: average })}` : ''}` : undefined} />
      {total > 8 && <SearchBar value={search} onChange={setSearch} placeholder={t('rating.searchPlaceholder')} />}
      {!shown.length && <EmptyState icon={Star} title={q ? t('rating.none') : t('rating.empty.title')} subtitle={q ? '' : t('rating.empty.subtitle')} />}
      {shown.map(([score, works]) => (
        <section key={score || 'note'} className="mt-6">
          <h2 className="mb-1 flex items-baseline gap-2">
            {score ? <b className="text-[26px] font-black leading-none tabular-nums text-primary">{score}</b> : null}
            <span className="text-[15px] font-black text-foreground">{score ? t(`rating.score.${score}`) : t('rating.onlyNote')}</span>
          </h2>
          <ul className="gap-x-10 lg:grid lg:grid-cols-2">
            {works.map((w) => (
              <li key={w.key} className="flex items-center gap-1 border-b border-border">
                <button type="button" data-route={detailPathFor(w.section, w.id)} onClick={() => navigate(detailPathFor(w.section, w.id))} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-start">
                  {w.i ? <WorkThumb section={w.section} workId={w.id} src={w.i} className="h-16 w-11 shrink-0 rounded-lg bg-white/5 object-cover" /> : <span className="h-16 w-11 shrink-0 rounded-lg bg-white/5" />}
                  <span className="min-w-0">
                    <span dir="auto" className="line-clamp-1 text-right text-[14.5px] font-bold text-foreground">{w.t || w.id}</span>
                    {w.n ? <span dir="auto" className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{w.n}</span> : null}
                  </span>
                </button>
                <button type="button" aria-label={t('rating.edit')} onClick={() => openRating({ section: w.section, id: w.id, title: w.t, image: w.i, genres: w.g })} className="grid h-12 w-12 shrink-0 place-items-center text-muted-foreground hover:text-foreground"><Pencil size={17} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
