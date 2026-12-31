import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, ChevronLeft, Languages, Minus, Plug, Plus, UserCheck, Wrench } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLang } from '@/lib/i18n';
import { TEAM } from '@/lib/siteAgents';
import { ActionCard, JobCard, TeamSettings } from '@/components/repair/AgentTeam';
import TeamFormation from './TeamFormation';
import TeamInspection from './TeamInspection';
import TeamSkills from './TeamSkills';
import TeamConnectors from './TeamConnectors';
import { Empty, Failed, Loading, counted, plate, quiet, useText } from './ui';

const VIEWS = {
  skills: { ar: 'مهارات الفريق', en: 'Team skills', hintAr: 'اكتب مهارة أو حمّلها، ويختار الفريق المناسب لكل طلب', hintEn: 'Write or download skills. The team picks what fits', Icon: BookOpen, View: TeamSkills },
  connectors: { ar: 'الموصلات والصور', en: 'Connectors and pictures', hintAr: 'خدمات خارجية يستعين بها الفريق', hintEn: 'Outside services the team can use', Icon: Plug, View: TeamConnectors },
};

// Tools that live outside this page. They are not in the burger menu, so this is the way in.
const ELSEWHERE = {
  translate: { ar: 'فريق الترجمة', en: 'Translation team', hintAr: 'يترجم نصًا أو صفحة أو ملف ترجمة، ويعطي كل سطر درجة', hintEn: 'Translates text, pages or subtitle files and scores every line', Icon: Languages, path: '/translate' },
  repair: { ar: 'فريق الإصلاح', en: 'Repair team', hintAr: 'محادثة فريق الموقع، وفحص هذا الجهاز وإصلاحه', hintEn: 'Chat with the site team, or check and fix this device', Icon: Wrench, event: 'zord-open-repair' },
};

function Stepper({ label, value, min, max, busy, onChange }) {
  const L = useText();
  const button = 'grid h-11 w-11 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-white disabled:opacity-35';
  return (
    <div className="flex items-center gap-2 px-1">
      <p className="min-w-0 flex-1 text-[12.5px] font-bold text-white/80">{label}</p>
      <button type="button" className={button} disabled={busy || value <= min} onClick={() => onChange(value - 1)} aria-label={`${label}: ${L('أقل', 'fewer')}`}><Minus size={15} /></button>
      <output className="w-8 text-center text-[15px] font-black tabular-nums text-white">{value}</output>
      <button type="button" className={button} disabled={busy || value >= max} onClick={() => onChange(value + 1)} aria-label={`${label}: ${L('أكثر', 'more')}`}><Plus size={15} /></button>
    </div>
  );
}

function Limits({ team }) {
  const L = useText();
  const { settings, savingSettings, saveSetting } = team;
  if (!settings) return null;
  return (
    <>
      <Stepper label={L('فرق تعمل في الوقت نفسه', 'Teams working at once')} value={settings.parallel || 1} min={1} max={3} busy={savingSettings} onChange={(v) => saveSetting({ parallel: v })} />
      <Stepper label={L('أقصى عدد للإصلاحات التلقائية يوميًا', 'Automatic fixes a day, at most')} value={settings.daily_limit} min={0} max={50} busy={savingSettings} onChange={(v) => saveSetting({ daily_limit: v })} />
    </>
  );
}

/** Home of the admin page: the team, what it needs from you, what it is doing. */
export default function AdminTeam({ team, requests, onOpen, onTalk }) {
  const { lang } = useLang();
  const L = useText();
  const navigate = useNavigate();
  const [agent, setAgent] = useState('');
  const [all, setAll] = useState(false);
  const [params, setParams] = useSearchParams();
  const view = VIEWS[params.get('v')];
  const show = (v) => { setParams(v ? { s: 'team', v } : { s: 'team' }); window.scrollTo({ top: 0 }); };
  const openTool = (id) => {
    const tool = ELSEWHERE[id];
    if (!tool) show(id);
    else if (tool.path) navigate(tool.path);
    else window.dispatchEvent(new CustomEvent(tool.event));
  };
  const { jobs, actions, undone, busyIds, act, decide } = team;

  const review = jobs.filter((j) => j.status === 'review');
  const proposed = actions.filter((a) => a.status === 'proposed');
  const waiting = review.length + proposed.length + requests;
  const work = useMemo(() => {
    const live = (j) => (['running', 'queued'].indexOf(j.status) + 3) % 3; // running, queued, then the rest
    return jobs.filter((j) => j.status !== 'review' && (!agent || j.agent === agent))
      .sort((a, b) => live(a) - live(b) || new Date(b.created_at) - new Date(a.created_at));
  }, [jobs, agent]);

  if (view) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => show('')} aria-label={L('رجوع إلى الفريق', 'Back to the team')} className="-ms-2 grid h-11 w-11 place-items-center rounded-xl text-white/75 hover:bg-white/[0.07]"><ArrowRight size={18} className="ltr:rotate-180" /></button>
          <h2 className="text-[17px] font-black text-white">{L(view.ar, view.en)}</h2>
        </div>
        <view.View />
      </div>
    );
  }
  if (team.loading) return <Loading />;
  if (team.error && !team.settings) return <Failed onRetry={() => team.refresh().catch(() => {})} />;
  const card = (job) => <JobCard key={job.id} job={job} undone={undone.has(job.id)} lang={lang} busy={busyIds.includes(job.id)} onAction={act} />;
  const shown = all ? work : work.slice(0, 6);

  return (
    <div className="space-y-7">
      <TeamFormation jobs={jobs} waiting={waiting} reading={team.reading} selected={agent} onSelect={setAgent} onLead={() => onTalk('')} />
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

      <TeamInspection team={team} />

      <section aria-labelledby="admin-tools">
        <h2 id="admin-tools" className="mb-2.5 text-[15px] font-black text-white">{L('أدوات الفريق', 'The team’s tools')}</h2>
        <div className={`${plate} divide-y divide-white/[0.06]`}>
          {Object.entries({ ...VIEWS, ...ELSEWHERE }).map(([id, v]) => (
            <button key={id} type="button" onClick={() => openTool(id)} className="flex min-h-16 w-full items-center gap-3 px-3.5 text-start">
              <v.Icon size={17} className="shrink-0 text-[rgb(var(--team-ink))]" />
              <span className="min-w-0 flex-1"><span className="block text-[13px] font-bold text-white/90">{L(v.ar, v.en)}</span><span className="block text-[12px] text-white/60">{L(v.hintAr, v.hintEn)}</span></span>
              <ChevronLeft size={16} className="shrink-0 text-white/50 ltr:rotate-180" />
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="admin-rules">
        <h2 id="admin-rules" className="mb-2.5 text-[15px] font-black text-white">{L('ما يفعله الفريق وحده', 'What the team does by itself')}</h2>
        <div className={`${plate} space-y-3 p-3`}>
          <TeamSettings team={team} className="flex-col sm:flex-row" />
          <Limits team={team} />
        </div>
      </section>
    </div>
  );
}
