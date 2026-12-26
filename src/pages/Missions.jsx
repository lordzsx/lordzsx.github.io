import { useMemo, useState } from 'react';
import { Check, Plus, Rocket, Trash2, Trophy } from 'lucide-react';
import PageHead from '@/components/PageHead';
import EmptyState from '@/components/EmptyState';
import { useLang } from '@/lib/i18n';
import { getSection } from '@/lib/storage';
import {
  DEFAULT_DAILY_MINUTES,
  DEFAULT_EPISODE_MINUTES,
  addMission,
  createMission,
  daysNeeded,
  finishDate,
  formatDay,
  formatDuration,
  loadMissions,
  minutesLeft,
  missionRange,
  missionSpan,
  nextEpisode,
  progressPercent,
  remainingEpisodes,
  removeMission,
  summary,
  updateMission,
  watchNext,
  watchedIn,
} from '@/lib/missions';

const field = 'w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-sm text-foreground outline-none focus:border-primary/40';

function MissionCard({ mission, onWatch, onUndo, onRemove, t }) {
  const { lang } = useLang();
  const { from, to } = missionRange(mission);
  const left = remainingEpisodes(mission);
  const minutes = minutesLeft(mission, mission.minutesPerEpisode);
  const days = daysNeeded(minutes, mission.minutesPerDay);
  const percent = progressPercent(mission);
  const next = nextEpisode(mission);
  const done = left === 0;

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-bold text-foreground">{mission.title}</h3>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            {t('missions.range', { from, to })} · {t('missions.episodesCount', { n: missionSpan(mission) })}
          </p>
        </div>
        <button type="button" onClick={onRemove} className="rounded-lg p-2 text-muted-foreground hover:text-red-400" aria-label={t('missions.delete')}>
          <Trash2 size={15} />
        </button>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${percent}%`, background: 'linear-gradient(90deg, rgb(var(--neon-rgb)), #22d3ee)' }}
        />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{t('missions.watchedOf', { done: watchedIn(mission), total: missionSpan(mission) })}</span>
        <span>{percent}%</span>
      </div>

      {done ? (
        <p className="mt-3 flex items-center gap-1.5 text-[12.5px] font-bold text-emerald-400">
          <Trophy size={14} /> {t('missions.finished')}
        </p>
      ) : (
        <div className="mt-3 space-y-1 text-[12.5px] text-foreground/90">
          <p>{t('missions.balance', {
            n: left,
            time: formatDuration(minutes, lang),
          })}</p>
          <p className="text-muted-foreground">
            {t('missions.eta', {
              days,
              date: formatDay(finishDate(new Date(), minutes, mission.minutesPerDay), lang),
            })}
          </p>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        {!done && (
          <button
            type="button"
            onClick={onWatch}
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-bold text-primary-foreground"
            style={{ background: 'linear-gradient(135deg, rgb(var(--neon-rgb)), #22d3ee)' }}
          >
            <Check size={14} /> {t('missions.markWatched', { ep: next })}
          </button>
        )}
        {watchedIn(mission) > 0 && (
          <button type="button" onClick={onUndo} className="rounded-xl border border-white/[0.08] px-3 py-2 text-[12px] text-muted-foreground">
            {t('missions.undo')}
          </button>
        )}
      </div>
    </div>
  );
}

export default function Missions() {
  const { t, lang } = useLang();
  const [missions, setMissions] = useState(() => loadMissions());
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState({
    title: '',
    from: '1',
    to: '12',
    minutesPerEpisode: String(DEFAULT_EPISODE_MINUTES),
    minutesPerDay: String(DEFAULT_DAILY_MINUTES),
  });

  // Library works as suggestions: a mission is usually about something you
  // already keep in My Zord.
  const works = useMemo(() => getSection('anime').slice(0, 60), []);
  const totals = useMemo(() => summary(missions), [missions]);

  const commit = (list) => {
    setMissions(list);
  };

  function submit(event) {
    event.preventDefault();
    try {
      const mission = createMission({
        title: draft.title,
        from: draft.from,
        to: draft.to,
        minutesPerEpisode: draft.minutesPerEpisode,
        minutesPerDay: draft.minutesPerDay,
      });
      commit(addMission(mission));
      setDraft({ ...draft, title: '', from: '1', to: '12' });
      setError('');
      setOpen(false);
    } catch {
      setError(t('missions.titleRequired'));
    }
  }

  return (
    <div className="p-4 lg:p-6">
      <PageHead
        title={t('missions.title')}
        note={t('missions.note')}
        side={(
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-bold text-primary-foreground"
            style={{ background: 'linear-gradient(135deg, rgb(var(--neon-rgb)), #22d3ee)' }}
          >
            <Plus size={15} /> {t('missions.new')}
          </button>
        )}
      >
        {null}
      </PageHead>

      {open && (
        <form onSubmit={submit} className="mb-4 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[11.5px] text-muted-foreground">{t('missions.work')}</span>
              <input
                className={field}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder={t('missions.workPlaceholder')}
                list="missions-works"
              />
              <datalist id="missions-works">
                {works.map((w) => (
                  <option key={w.id || w.malId || w.title} value={w.title || w.name} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11.5px] text-muted-foreground">{t('missions.from')}</span>
              <input className={field} type="number" min="1" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11.5px] text-muted-foreground">{t('missions.to')}</span>
              <input className={field} type="number" min="1" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11.5px] text-muted-foreground">{t('missions.minutesPerEpisode')}</span>
              <input className={field} type="number" min="1" value={draft.minutesPerEpisode} onChange={(e) => setDraft({ ...draft, minutesPerEpisode: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11.5px] text-muted-foreground">{t('missions.minutesPerDay')}</span>
              <input className={field} type="number" min="1" value={draft.minutesPerDay} onChange={(e) => setDraft({ ...draft, minutesPerDay: e.target.value })} />
            </label>
          </div>
          {error && <p className="mt-2 text-[12px] text-red-400">{error}</p>}
          <div className="mt-3 flex items-center gap-2">
            <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-[12.5px] font-bold text-primary-foreground">
              {t('missions.create')}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-[12px] text-muted-foreground">
              {t('missions.cancel')}
            </button>
          </div>
        </form>
      )}

      {missions.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-4 py-3 text-[12px] text-muted-foreground">
          <span className="flex items-center gap-1.5 font-bold text-foreground"><Rocket size={14} /> {t('missions.summaryLeft', { n: totals.missions })}</span>
          <span>{t('missions.summaryEpisodes', { done: totals.watched, total: totals.episodes })}</span>
          <span>{formatDuration(totals.minutes, lang)}</span>
          <span>{formatDay(totals.date, lang)}</span>
        </div>
      )}

      {missions.length === 0 ? (
        <EmptyState icon={Rocket} title={t('missions.empty')} subtitle={t('missions.emptyHint')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {missions.map((mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              t={t}
              onWatch={() => commit(updateMission(mission.id, { watched: watchNext(mission).watched }))}
              onUndo={() => commit(updateMission(mission.id, { watched: mission.watched.slice(0, -1) }))}
              onRemove={() => commit(removeMission(mission.id))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
