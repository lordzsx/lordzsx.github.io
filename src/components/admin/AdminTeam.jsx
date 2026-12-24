import { useMemo, useState } from 'react';
import { ChevronLeft, Minus, Plus, UserCheck } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { TEAM } from '@/lib/siteAgents';
import { ActionCard, JobCard, TeamSettings } from '@/components/repair/AgentTeam';
import TeamFormation from './TeamFormation';
import { Empty, Failed, Loading, counted, plate, quiet, useText } from './ui';

function DailyLimit({ team }) {
  const L = useText();
  const { settings, savingSettings, saveSetting } = team;
  if (!settings) return null;
  const step = (by) => saveSetting({ daily_limit: Math.min(50, Math.max(0, settings.daily_limit + by)) });
  const button = 'grid h-11 w-11 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-white disabled:opacity-35';
  return (
    <div className="flex items-center gap-2 px-1">
      <p className="min-w-0 flex-1 text-[12.5px] font-bold text-white/80">{L('أقصى عدد للإصلاحات التلقائية يوميًا', 'Automatic fixes a day, at most')}</p>
      <button type="button" className={button} disabled={savingSettings || settings.daily_limit <= 0} onClick={() => step(-1)} aria-label={L('أقل', 'Fewer')}><Minus size={15} /></button>
      <output className="w-8 text-center text-[15px] font-black tabular-nums text-white">{settings.daily_limit}</output>
      <button type="button" className={button} disabled={savingSettings || settings.daily_limit >= 50} onClick={() => step(1)} aria-label={L('أكثر', 'More')}><Plus size={15} /></button>
    </div>
  );
}

/** Home of the admin page: the team, what it needs from you, what it is doing. */
export default function AdminTeam({ team, requests, onOpen, onTalk }) {
  const { lang } = useLang();
  const L = useText();
  const [agent, setAgent] = useState('');
  const [all, setAll] = useState(false);
  const { jobs, actions, undone, busyIds, act, decide } = team;

  const review = jobs.filter((j) => j.status === 'review');
  const proposed = actions.filter((a) => a.status === 'proposed');
  const waiting = review.length + proposed.length + requests;
  const work = useMemo(() => {
    const live = (j) => (['running', 'queued'].indexOf(j.status) + 3) % 3; // running, queued, then the rest
    return jobs.filter((j) => j.status !== 'review' && (!agent || j.agent === agent))
      .sort((a, b) => live(a) - live(b) || new Date(b.created_at) - new Date(a.created_at));
  }, [jobs, agent]);

  if (team.loading) return <Loading />;
  if (team.error && !team.settings) return <Failed onRetry={() => team.refresh().catch(() => {})} />;
  const card = (job) => <JobCard key={job.id} job={job} undone={undone.has(job.id)} lang={lang} busy={busyIds.includes(job.id)} onAction={act} />;
  const shown = all ? work : work.slice(0, 6);

  return (
    <div className="space-y-7">
      <TeamFormation jobs={jobs} waiting={waiting} reading={!!team.pendingText} selected={agent} onSelect={setAgent} onLead={() => onTalk('')} />
      {team.error && <p role="alert" className="text-[12.5px] font-bold text-rose-300">{team.error}</p>}

      <section aria-labelledby="admin-waiting">
        <h2 id="admin-waiting" className="mb-2.5 text-[15px] font-black text-white">{L('ينتظر قرارك', 'Waiting for you')}</h2>
        <div className="space-y-2.5">
          {requests > 0 && (
            <button type="button" onClick={() => onOpen('people')} className={`${plate} flex min-h-14 w-full items-center gap-3 px-3.5 text-start`}>
              <UserCheck size={17} className="shrink-0 text-amber-300" />
              <span className="flex-1 text-[13px] font-bold text-white/90">{counted(requests, lang, ['طلب صلاحية واحد', 'طلبا صلاحية', 'طلبات صلاحية', 'طلب صلاحية'], ['access request', 'access requests'])}</span>
              <ChevronLeft size={16} className="text-white/50 ltr:rotate-180" />
            </button>
          )}
          {proposed.map((item) => <ActionCard key={item.id} item={item} busy={busyIds.includes(item.id)} onDecide={decide} />)}
          {review.map(card)}
          {!waiting && <Empty>{L('لا شيء ينتظرك الآن.', 'Nothing is waiting for you.')}</Empty>}
        </div>
      </section>

      <section aria-labelledby="admin-work">
        <div className="mb-2.5 flex min-h-8 items-center gap-2">
          <h2 id="admin-work" className="flex-1 text-[15px] font-black text-white">{agent ? `${L('مهام', 'Jobs of the')} ${TEAM[agent][lang === 'en' ? 'en' : 'ar']}` : L('عمل الفريق', 'The team’s work')}</h2>
          {agent && <button type="button" onClick={() => setAgent('')} className="h-11 px-2 text-[12.5px] font-bold text-[rgb(var(--team-ink))]">{L('عرض الكل', 'Show all')}</button>}
        </div>
        <div className="space-y-2.5">
          {shown.map(card)}
          {!work.length && <Empty>{L('لا مهام بعد. اطلب من الفريق أول تعديل.', 'No jobs yet. Ask the team for a first change.')}</Empty>}
          {work.length > shown.length && <button type="button" onClick={() => setAll(true)} className={`${quiet} w-full`}>{L(`اعرض ${work.length - shown.length} أخرى`, `Show ${work.length - shown.length} more`)}</button>}
        </div>
      </section>

      <section aria-labelledby="admin-rules">
        <h2 id="admin-rules" className="mb-2.5 text-[15px] font-black text-white">{L('ما يفعله الفريق وحده', 'What the team does by itself')}</h2>
        <div className={`${plate} space-y-3 p-3`}>
          <TeamSettings team={team} className="flex-col sm:flex-row" />
          <DailyLimit team={team} />
        </div>
      </section>
    </div>
  );
}
