import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CalendarCheck, Check, CheckCircle2, Clapperboard, Flame, Globe2, Heart, Hourglass, Library, Minus, Plus, Tags, Trophy, Tv } from 'lucide-react';
import PageHead from '@/components/PageHead';
import { achievementList, finishedIn, goalYear, weekProgress } from '@/lib/achievementsCore';
import { EARNED_EVENT, currentStats, getEarned, getGoal, loadGoal, setGoal } from '@/lib/achievements';
import { countOf } from '@/lib/arCount';
import { DAYS_EVENT, getDays, hydrateDays } from '@/lib/dayLog';
import { dayKey, streaks } from '@/lib/dayLogCore';
import { useLang } from '@/lib/i18n';
import { MARKS_EVENT } from '@/lib/readMarks';
import { useLibraryVersion } from '@/lib/storage';
import '@/styles/year.css';

const ICONS = { finished: CheckCircle2, episodes: Tv, chapters: BookOpen, streak: Flame, weeks: CalendarCheck, movies: Clapperboard, genres: Tags, origins: Globe2, classics: Hourglass, favorites: Heart, library: Library };
/** What each family counts, for "25 episodes". */
const UNIT = { finished: 'work', episodes: 'episode', chapters: 'chapter', streak: 'day', weeks: 'week', movies: 'movie', genres: 'genre', origins: 'kind', classics: 'work', favorites: 'work', library: 'work' };

/** Counts again after marks, days or the library change, a moment later. */
function useProgress() {
  const version = useLibraryVersion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let timer = 0;
    const later = () => { clearTimeout(timer); timer = window.setTimeout(() => setTick((n) => n + 1), 300); };
    const events = [DAYS_EVENT, MARKS_EVENT, EARNED_EVENT];
    events.forEach((e) => window.addEventListener(e, later));
    hydrateDays().catch(() => {});
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, later)); };
  }, []);
  return useMemo(() => {
    const now = new Date();
    const days = getDays(now.getFullYear() - 1, now.getFullYear());
    return { days, list: achievementList(currentStats(now), getEarned()), week: weekProgress(days, dayKey(now)), streak: streaks(days, dayKey(now)) };
  }, [version, tick]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Week({ week }) {
  const { t, lang } = useLang();
  return (
    <section aria-labelledby="week-goals">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 id="week-goals" className="section-title">{t('achv.week')}</h2>
        <span className="text-[13px] text-muted-foreground">{week.daysLeft === 1 ? t('achv.lastDay') : t('achv.daysLeft', { days: countOf(week.daysLeft, 'day', lang) })}</span>
      </div>
      <p className="page-note mb-1">{week.done ? t('achv.weekDone') : t('achv.weekNote')}</p>
      <ul className="divide-y divide-border">
        {week.goals.map((g) => (
          <li key={g.id} className="py-3.5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-[15px] font-bold text-foreground">{t(`achv.goal.${g.id}`, { n: countOf(g.target, { episodes: 'episode', chapters: 'chapter', days: 'day', works: 'work', finished: 'work' }[g.id], lang, 'obj') })}</span>
              {g.done
                ? <span className="flex shrink-0 items-center gap-1 text-[13px] font-black text-primary"><Check size={16} strokeWidth={3} /> {t('achv.done')}</span>
                : <span dir="ltr" className="shrink-0 text-[14px] font-black tabular-nums text-muted-foreground">{g.value} / {g.target}</span>}
            </div>
            <span className="year-bar"><i style={{ width: `${(g.value / g.target) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function YearGoal({ days }) {
  const { t, lang } = useLang();
  const now = new Date();
  const year = goalYear(now);
  const [goal, setLocal] = useState(() => getGoal(year));
  const [draft, setDraft] = useState(0); // 0 while not editing
  useEffect(() => { let live = true; loadGoal(year).then((n) => live && setLocal(n)).catch(() => {}); return () => { live = false; }; }, [year]);
  const save = () => { setLocal(draft); setGoal(year, draft).catch(() => {}); setDraft(0); };
  const done = finishedIn(days, year);
  const step = (by) => setDraft((n) => Math.min(999, Math.max(1, n + by)));
  const stepBtn = 'grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-border text-foreground active:scale-95';
  return (
    <section aria-labelledby="year-goal">
      <h2 id="year-goal" className="section-title">{t('achv.year', { year })}</h2>
      {draft > 0 ? (
        <>
          <p className="page-note mb-4">{t('achv.yearAsk', { year })}</p>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => step(-1)} aria-label={t('achv.less')} className={stepBtn}><Minus size={18} /></button>
            <output className="min-w-20 text-center text-[34px] font-black tabular-nums text-foreground">{draft}</output>
            <button type="button" onClick={() => step(1)} aria-label={t('achv.moreOne')} className={stepBtn}><Plus size={18} /></button>
            <button type="button" onClick={save} className="ms-auto h-12 rounded-xl bg-primary px-6 text-[14px] font-black text-primary-foreground">{t('achv.saveGoal')}</button>
          </div>
        </>
      ) : goal ? (
        <>
          <p className="page-note mb-3">{done >= goal ? t('achv.yearDone') : now.getFullYear() < year ? t('achv.yearSoon') : t('achv.yearNote')}</p>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[34px] font-black tabular-nums text-foreground" dir="ltr">{done}<span className="text-[18px] text-muted-foreground"> / {goal}</span></p>
            <button type="button" onClick={() => setDraft(goal)} className="min-h-11 px-2 text-[14px] font-bold text-primary">{t('achv.changeGoal')}</button>
          </div>
          <span className="year-bar mt-2"><i style={{ width: `${Math.min(100, (done / goal) * 100)}%` }} /></span>
        </>
      ) : (
        <>
          <p className="page-note mb-4">{t('achv.yearIntro', { year })}</p>
          <button type="button" onClick={() => setDraft(24)} className="h-12 rounded-xl border border-border bg-card px-5 text-[14px] font-black text-foreground">{t('achv.setGoal')}</button>
        </>
      )}
      <p className="sr-only" aria-live="polite">{goal ? countOf(goal, 'work', lang) : ''}</p>
    </section>
  );
}

function Medal({ item }) {
  const { t, lang } = useLang();
  const Icon = ICONS[item.id] || Trophy;
  const count = (n) => countOf(n, UNIT[item.id], lang, 'obj');
  return (
    <li className="flex items-center gap-3.5 py-4">
      <span className="seal" data-on={item.level ? '' : undefined} style={/** @type {any} */ ({ '--pct': item.pct })}>
        <Icon size={25} />
        {item.level > 0 && <b dir="ltr">{item.level}</b>}
      </span>
      <div className="min-w-0">
        <h3 className="text-[15px] font-black text-foreground">{t(`achv.name.${item.id}`)}</h3>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{item.next ? t(`achv.do.${item.id}`, { n: count(item.next) }) : t('achv.top')}</p>
        <p className="text-[12.5px] font-bold text-foreground/75">{item.next
          ? <span dir="ltr" className="tabular-nums">{Math.min(item.value, item.next).toLocaleString('en-US')} / {item.next.toLocaleString('en-US')}</span>
          : countOf(item.value, UNIT[item.id], lang)}</p>
      </div>
    </li>
  );
}

/** This week's goals, the year goal, and every seal with what the next one takes. */
export default function Achievements() {
  const { t, lang, dir } = useLang();
  const { days, list, week, streak } = useProgress();
  const total = list.reduce((n, f) => n + f.level, 0);
  const all = list.reduce((n, f) => n + f.levels.length, 0);
  // Earned first, then whichever is closest to its next level.
  const shown = [...list].sort((a, b) => Number(b.level > 0) - Number(a.level > 0) || b.pct - a.pct);
  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-4 sm:px-6 pb-28 pt-4 lg:pb-12 lg:pt-6" dir={dir}>
      <PageHead title={t('achv.title')} note={streak.now > 0 ? t('achv.streakNow', { days: countOf(streak.now, 'day', lang) }) : t('achv.note')} />
      <div className="grid gap-9 md:grid-cols-2 md:gap-12">
        <Week week={week} />
        <YearGoal days={days} />
      </div>
      <section className="mt-10" aria-labelledby="seals">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="seals" className="section-title">{t('achv.seals')}</h2>
          <span dir="ltr" className="page-count">{total} / {all}</span>
        </div>
        <ul className="mt-1 grid divide-y divide-border sm:grid-cols-2 sm:gap-x-10 sm:divide-y-0 lg:grid-cols-3">{shown.map((item) => <Medal key={item.id} item={item} />)}</ul>
      </section>
    </div>
  );
}
