import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing, BookOpen, Check, Plus, RefreshCw, Rocket, Trash2, Trophy, Tv,
} from 'lucide-react';
import PageHead from '@/components/PageHead';
import EmptyState from '@/components/EmptyState';
import { useLang } from '@/lib/i18n';
import { getSection } from '@/lib/storage';
import { getWatchHistory } from '@/lib/userStore';
import { requestPushPermission, showNotificationSW } from '@/lib/notificationService';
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
  saveMissions,
  summary,
  updateMission,
  watchNext,
  watchedIn,
} from '@/lib/missions';
import { dismissAuto, loadDismissed, planAutoMissions } from '@/lib/missionSync';
import {
  actionVerb, countLabel, dueReminders, markNotified, pendingReminders,
} from '@/lib/missionReminders';

const field = 'w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary/40';
const neonButton = { background: 'linear-gradient(135deg, rgb(var(--neon-rgb)), #22d3ee)' };

function MissionCard({ mission, onWatch, onUndo, onRemove, t }) {
  const { lang } = useLang();
  const [askDelete, setAskDelete] = useState(false);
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
          <h3 className="truncate text-[16.5px] font-bold text-foreground">{mission.title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <span>{t('missions.range', { from, to })}</span>
            <span>·</span>
            <span>{countLabel(missionSpan(mission), mission.unit, lang)}</span>
            {mission.auto && (
              <span className="rounded-full border border-primary/30 px-2 py-[1px] text-[11.5px] text-primary">
                {t('missions.auto')}
              </span>
            )}
          </p>
        </div>
        {askDelete ? (
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={onRemove} className="rounded-lg bg-red-500/15 px-2 py-1 text-[12px] font-bold text-red-400">
              {t('missions.deleteYes')}
            </button>
            <button type="button" onClick={() => setAskDelete(false)} className="rounded-lg px-2 py-1 text-[12px] text-muted-foreground">
              {t('missions.deleteNo')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAskDelete(true)}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:text-red-400"
            aria-label={t('missions.delete')}
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="h-full rounded-full transition-all" style={{ width: `${percent}%`, ...neonButton }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[12px] text-muted-foreground">
        <span>{t('missions.watchedOf', { done: watchedIn(mission), total: missionSpan(mission) })}</span>
        <span>{percent}%</span>
      </div>

      {done ? (
        <p className="mt-3 flex items-center gap-1.5 text-[13.5px] font-bold text-emerald-400">
          <Trophy size={14} /> {t('missions.finished')}
        </p>
      ) : (
        <div className="mt-3 space-y-1 text-[13.5px] text-foreground/90">
          <p>{countLabel(left, mission.unit, lang)} · {t('missions.balance', { time: formatDuration(minutes, lang) })}</p>
          <p className="text-muted-foreground">
            {t('missions.eta', { days, date: formatDay(finishDate(new Date(), minutes, mission.minutesPerDay), lang) })}
          </p>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        {!done && (
          <button type="button" onClick={onWatch} className="flex items-center gap-1.5 rounded-xl px-3.5 py-3 text-[13px] font-bold text-primary-foreground" style={neonButton}>
            <Check size={14} /> {actionVerb(mission.unit, lang)} {next}
          </button>
        )}
        {watchedIn(mission) > 0 && (
          <button type="button" onClick={onUndo} className="rounded-xl border border-white/[0.08] px-3.5 py-3 text-[13px] text-muted-foreground">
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
  const [syncNote, setSyncNote] = useState(null);
  const [pushNote, setPushNote] = useState('');
  const [busy, setBusy] = useState('');
  const [draft, setDraft] = useState({
    title: '',
    from: '1',
    to: '12',
    minutesPerEpisode: String(DEFAULT_EPISODE_MINUTES),
    minutesPerDay: String(DEFAULT_DAILY_MINUTES),
    unit: 'episode',
  });

  const libraryItems = useMemo(() => [
    ...getSection('anime').map((item) => ({ ...item, section: 'anime' })),
    ...getSection('manga').map((item) => ({ ...item, section: 'manga' })),
  ], []);
  const works = useMemo(() => libraryItems.filter((item) => item.section !== 'manga').slice(0, 60), [libraryItems]);

  const remind = useMemo(() => dueReminders(missions, lang), [missions, lang]);
  const ordered = useMemo(() => [...missions].sort((a, b) => {
    const aDone = remainingEpisodes(a) === 0 ? 1 : 0;
    const bDone = remainingEpisodes(b) === 0 ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return minutesLeft(a, a.minutesPerEpisode) - minutesLeft(b, b.minutesPerEpisode);
  }), [missions]);
  const totals = useMemo(() => summary(missions), [missions]);

  // The library is the source: every work being watched or read becomes one
  // mission, and the watch history is what moves it forward.
  const syncLibrary = useCallback(async () => {
    setBusy('sync');
    let history = [];
    try {
      history = (await getWatchHistory()) || [];
    } catch {
      history = [];
    }
    const next = planAutoMissions({
      items: libraryItems,
      history,
      missions: loadMissions(),
      dismissed: loadDismissed(),
    });
    saveMissions(next.missions);
    setMissions(next.missions);
    setSyncNote(next);
    setBusy('');
    return next;
  }, [libraryItems]);

  useEffect(() => {
    syncLibrary();
  }, [syncLibrary]);

  async function sendReminders() {
    const list = pendingReminders(missions, lang);
    if (!list.length) {
      setPushNote(t('missions.nothingNew'));
      return;
    }
    setBusy('push');
    try {
      await requestPushPermission();
      for (const reminder of list.slice(0, 5)) {
        await showNotificationSW(reminder.title, {
          body: reminder.body,
          tag: reminder.key,
          data: { url: reminder.url },
        });
      }
      markNotified(list.map((reminder) => reminder.key));
      setPushNote(t('missions.pushSent', { n: Math.min(list.length, 5) }));
    } catch (e) {
      setPushNote(e?.message || t('missions.pushBlocked'));
    } finally {
      setBusy('');
    }
  }

  function submit(event) {
    event.preventDefault();
    try {
      const mission = createMission({
        title: draft.title,
        from: draft.from,
        to: draft.to,
        minutesPerEpisode: draft.minutesPerEpisode,
        minutesPerDay: draft.minutesPerDay,
        unit: draft.unit,
      });
      setMissions(addMission(mission));
      setDraft({ ...draft, title: '', from: '1', to: '12' });
      setError('');
      setOpen(false);
    } catch {
      setError(t('missions.titleRequired'));
    }
  }

  function forget(mission) {
    if (mission.auto && mission.sourceKey) dismissAuto(mission.sourceKey);
    setMissions(removeMission(mission.id));
  }

  return (
    <div className="min-h-screen px-4 pb-28 pt-4 lg:px-6 lg:pb-10 lg:pt-6">
      <PageHead
        title={t('missions.title')}
        note={t('missions.note')}
        side={(
          <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-[13.5px] font-bold text-primary-foreground" style={neonButton}>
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
              <span className="mb-1 block text-[12.5px] text-muted-foreground">{t('missions.work')}</span>
              <input
                className={field}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder={t('missions.workPlaceholder')}
                list="missions-works"
              />
              <datalist id="missions-works">
                {works.map((w) => (
                  <option key={w.malId || w.id || w.title} value={w.title || w.name} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] text-muted-foreground">{t('missions.from')}</span>
              <input className={field} type="number" min="1" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] text-muted-foreground">{t('missions.to')}</span>
              <input className={field} type="number" min="1" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] text-muted-foreground">{t('missions.unit')}</span>
              <select
                className={field}
                value={draft.unit}
                onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
              >
                <option value="episode">{t('missions.unitAnime')}</option>
                <option value="chapter">{t('missions.unitManga')}</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] text-muted-foreground">{t('missions.minutesPerEpisode')}</span>
              <input className={field} type="number" min="1" value={draft.minutesPerEpisode} onChange={(e) => setDraft({ ...draft, minutesPerEpisode: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] text-muted-foreground">{t('missions.minutesPerDay')}</span>
              <input className={field} type="number" min="1" value={draft.minutesPerDay} onChange={(e) => setDraft({ ...draft, minutesPerDay: e.target.value })} />
            </label>
          </div>
          {error && <p className="mt-2 text-[13px] text-red-400">{error}</p>}
          <div className="mt-3 flex items-center gap-2">
            <button type="submit" className="rounded-xl bg-primary px-4 py-2.5 text-[13.5px] font-bold text-primary-foreground">
              {t('missions.create')}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-[13px] text-muted-foreground">
              {t('missions.cancel')}
            </button>
          </div>
        </form>
      )}

      <div className="mb-4 rounded-2xl border border-primary/20 bg-primary/[0.04] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-foreground">
            <BellRing size={15} /> {t('missions.reminders')}
          </h2>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={syncLibrary}
              disabled={busy === 'sync'}
              className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] px-2.5 py-2.5 text-[12.5px] text-muted-foreground disabled:opacity-50"
            >
              <RefreshCw size={12} className={busy === 'sync' ? 'animate-spin' : ''} /> {t('missions.sync')}
            </button>
            <button
              type="button"
              onClick={sendReminders}
              disabled={busy === 'push'}
              className="rounded-lg bg-primary px-2.5 py-2.5 text-[12.5px] font-bold text-primary-foreground disabled:opacity-50"
            >
              {busy === 'push' ? t('missions.pushing') : t('missions.push')}
            </button>
          </div>
        </div>

        {remind.length === 0 ? (
          <p className="mt-2 text-[13px] text-muted-foreground">{t('missions.remindersEmpty')}</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {remind.slice(0, 4).map((reminder) => (
              <li key={reminder.key} className="flex items-center justify-between gap-2 text-[13.5px]">
                <span className="min-w-0 flex-1 break-words leading-snug text-foreground/90">{reminder.body}</span>
                <Link to={reminder.url} className="shrink-0 px-2 py-1 text-[13px] text-primary">
                  {t('missions.open')}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {syncNote && (syncNote.added > 0 || syncNote.updated > 0 || syncNote.skipped > 0) && (
          <p className="mt-2 text-[12px] text-muted-foreground">
            {t('missions.synced', { added: syncNote.added, updated: syncNote.updated })}
            {syncNote.skipped ? ` ${t('missions.skipped', { n: syncNote.skipped })}` : ''}
          </p>
        )}
        {pushNote && <p className="mt-1 text-[12px] text-primary">{pushNote}</p>}
      </div>

      {missions.length > 0 && (
        <div className="mb-4 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
            <span className="flex items-center gap-1.5 font-bold text-foreground"><Rocket size={14} /> {t('missions.summaryLeft', { n: totals.missions })}</span>
            <span>{t('missions.summaryEpisodes', { done: totals.watched, total: totals.episodes })}</span>
            <span>{formatDuration(totals.minutes, lang)}</span>
            <span>{formatDay(totals.date, lang)}</span>
            <span className="w-full font-bold text-primary sm:ms-auto sm:w-auto">{totals.percent}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full" style={{ width: `${totals.percent}%`, ...neonButton }} />
          </div>
        </div>
      )}

      {missions.length === 0 ? (
        <EmptyState icon={Rocket} title={t('missions.empty')} subtitle={t('missions.emptyHint')} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ordered.map((mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              t={t}
              onWatch={() => setMissions(updateMission(mission.id, { watched: watchNext(mission).watched }))}
              onUndo={() => setMissions(updateMission(mission.id, { watched: mission.watched.slice(0, -1) }))}
              onRemove={() => forget(mission)}
            />
          ))}
        </div>
      )}

      <div className="mt-6 flex items-center justify-center gap-4 text-[12px] text-muted-foreground">
        <span className="flex items-center gap-1"><Tv size={12} /> {t('missions.legendWatch')}</span>
        <span className="flex items-center gap-1"><BookOpen size={12} /> {t('missions.legendRead')}</span>
      </div>
    </div>
  );
}
