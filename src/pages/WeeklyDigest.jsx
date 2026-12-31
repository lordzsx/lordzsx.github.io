import WorkThumb from '@/components/media/WorkThumb';
import LibraryMark from '@/components/media/LibraryMark';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import PageHead from '@/components/PageHead';
import LoadFailed from '@/components/media/LoadFailed';
import { NewsRow } from '@/components/news/NewsCard';
import { loadWeek } from '@/lib/weeklyDigest';
import { releasesLabel } from '@/lib/weekSummary';
import { detailPathFor } from '@/lib/workId';
import { useLang } from '@/lib/i18n';

const CHIPS = 6;

/** A work with something new: its name opens the page, each number opens itself. */
function WorkRow({ work, when = '' }) {
  const { t, lang } = useLang();
  const base = detailPathFor(work.section, work.malId);
  const to = (n) => `${base}?${work.section === 'anime' ? 'ep' : 'chapter'}=${n}`;
  const rest = work.numbers.length - CHIPS;
  return (
    <article className="flex gap-3.5 py-3.5">
      <Link to={base} tabIndex={-1} aria-hidden="true" className="h-[96px] w-[66px] shrink-0 overflow-hidden rounded-md bg-muted">
        {work.imageUrl && <WorkThumb section={work.section} workId={work.malId} src={work.imageUrl} className="h-full w-full object-cover" />}
      </Link>
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-black leading-[1.55] text-foreground line-clamp-2"><Link to={base} className="block"><bdi>{work.title}</bdi></Link></h3>
        <p className="mt-0.5 text-[12.5px] text-muted-foreground">{releasesLabel(work, lang)}{when ? `، ${when}` : ''}</p>
        <LibraryMark section={work.section} workId={work.malId} className="mt-1.5" />
        {!when && (
          <div className="mt-2 flex flex-wrap gap-2">
            {work.numbers.slice(0, CHIPS).map((n) => (
              <Link key={n} to={to(n)} aria-label={`${work.title}: ${releasesLabel({ ...work, numbers: [n] }, lang)}`}
                className="grid h-10 min-w-11 place-items-center rounded-lg border border-border bg-card px-3 text-[13.5px] font-bold tabular-nums text-foreground hover:border-primary">{n}</Link>
            ))}
            {rest > 0 && <Link to={base} className="grid h-10 place-items-center rounded-lg px-2 text-[13px] font-bold text-primary">{t('week.more', { n: rest })}</Link>}
          </div>
        )}
      </div>
    </article>
  );
}

function Part({ title, children }) {
  return <section className="mt-7"><h2 className="section-title mb-1">{title}</h2><div className="divide-y divide-border">{children}</div></section>;
}

/** What came out in the last seven days that the reader has not opened yet. */
export default function WeeklyDigest() {
  const { t, dir, lang } = useLang();
  const [week, setWeek] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try { setWeek(await loadWeek()); return true; } catch { setFailed(true); return false; }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (failed && !week) return <LoadFailed id="week" message={t('week.failed')} onRetry={load} />;
  const airTime = (at) => new Date(at).toLocaleString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
  const nothing = week && !week.partial && !week.chapters.length && !week.episodes.length && !week.news.length;

  return (
    <div className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-28 pt-4 sm:px-6 lg:pb-10 lg:pt-6" dir={dir}>
      <PageHead title={t('week.title')} note={t('week.note')} />
      {!week && (
        <div role="status" aria-busy="true" className="mt-6 space-y-4">
          {[1, 2, 3, 4].map((n) => <div key={n} className="flex gap-3.5"><span className="h-[96px] w-[66px] rounded-md shimmer" /><span className="mt-2 h-5 flex-1 rounded shimmer" /></div>)}
        </div>
      )}
      {week?.partial && (
        <p role="alert" className="mt-4 rounded-xl border border-border bg-card px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
          {t('week.partial')} <button type="button" onClick={load} className="min-h-8 font-bold text-primary">{t('week.retry')}</button>
        </p>
      )}
      {nothing && (
        <div className="py-14 text-center">
          <CheckCircle2 size={36} className="mx-auto text-primary" />
          <p className="mt-3 text-[15px] font-black text-foreground">{t('week.nothing')}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">{t('week.nothingNote')}</p>
        </div>
      )}
      {week?.chapters.length > 0 && <Part title={t('week.chapters')}>{week.chapters.map((w) => <WorkRow key={w.malId} work={w} />)}</Part>}
      {week?.episodes.length > 0 && <Part title={t('week.episodes')}>{week.episodes.map((w) => <WorkRow key={w.malId} work={w} />)}</Part>}
      {week?.news.length > 0 && <Part title={t('week.news')}>{week.news.map(({ article }) => <NewsRow key={article.source_url} article={article} />)}</Part>}
      {week?.upcoming.length > 0 && <Part title={t('week.upcoming')}>{week.upcoming.map((w) => <WorkRow key={w.malId} work={w} when={airTime(w.at)} />)}</Part>}
    </div>
  );
}
