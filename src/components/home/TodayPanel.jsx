import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import Cover from '@/components/media/Cover';
import LibraryMark from '@/components/media/LibraryMark';
import SelectMark from '@/components/media/SelectMark';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { getBestImage } from '@/lib/imageUtils';
import { useSelectable } from '@/lib/multiSelect';
import { airingState, fetchScheduleDay, ksaTime, readScheduleCache, writeScheduleCache } from '@/lib/scheduleData';
import { getDisplayTitle } from '@/lib/titleSystem';
import { afterTurn } from '@/lib/turnState';
import { detailPathFor } from '@/lib/workId';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WIDE = '(min-width: 1360px)';
const ORDER = { live: 0, soon: 1, unknown: 2, done: 3 };

function Row({ anime, state, time }) {
  const { t } = useLang();
  const navigate = useNavigate();
  const pick = useSelectable([{ item: anime, section: 'anime' }]);
  const title = getDisplayTitle(anime);
  return (
    <li {...pick.cardProps} data-selected={pick.state === 'all' ? '' : undefined}>
      <button type="button" className="today-row" data-state={state.kind} title={title}
        onClick={(e) => { if (!pick.press(e)) navigate(detailPathFor('anime', anime.mal_id)); }}>
        <span className="today-time">{state.kind === 'live' ? t('schedule.now') : time || '—'}</span>
        <span className="today-cover"><Cover src={getBestImage(anime.images)} workId={anime.mal_id} title={title} loading="lazy" /><SelectMark pick={pick} /></span>
        <span className="min-w-0 flex-1">
          <span dir="auto" className="zord-title line-clamp-2 text-[13.5px] font-bold leading-snug text-foreground">{title}</span>
          <LibraryMark section="anime" workId={anime.mal_id} item={anime} className="mt-1" />
        </span>
      </button>
    </li>
  );
}

/** What airs today, beside the works in progress. Only where the window has a side to spare. */
export default function TodayPanel() {
  const { t, lang } = useLang();
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  const [day] = useState(() => new Date());
  const key = DAYS[day.getDay()];
  const [items, setItems] = useState(() => readScheduleCache(key)?.items || []);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const media = window.matchMedia(WIDE);
    const read = () => setWide(media.matches);
    media.addEventListener('change', read);
    const clock = setInterval(() => setNow(Date.now()), 60000);
    return () => { media.removeEventListener('change', read); clearInterval(clock); };
  }, []);
  useEffect(() => {
    if (!wide) return undefined;
    const cached = readScheduleCache(key);
    if (cached && !cached.stale) return undefined;
    let live = true;
    const stop = afterTurn(() => fetchScheduleDay(key).then((list) => {
      if (!list.length) return;
      writeScheduleCache(key, list);
      if (live) setItems(list);
    }, () => { /* the list stays as it was */ }));
    return () => { live = false; stop?.(); };
  }, [wide, key]);

  const rows = useMemo(() => filterItems(items)
    .map((anime) => ({ anime, state: airingState(anime, day, now), time: ksaTime(anime, lang === 'en') }))
    .sort((a, b) => ORDER[a.state.kind] - ORDER[b.state.kind]
      || (a.state.kind === 'done' ? b.state.start - a.state.start : (a.state.start || 0) - (b.state.start || 0)))
    .slice(0, 12), [items, day, now, lang]);
  if (!wide || !rows.length) return null;

  return (
    <aside className="today" aria-label={t('home.today')}>
      <div className="flex items-center justify-between gap-3 px-4 pt-3.5">
        <h3 className="section-title">{t('home.today')}</h3>
        <Link to="/schedule" className="section-more">{t('nav.schedule')} <ChevronLeft size={14} className="ltr:rotate-180" /></Link>
      </div>
      <ul className="today-list">{rows.map((row) => <Row key={row.anime.mal_id} {...row} />)}</ul>
    </aside>
  );
}
