import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, Bot, Bug, MessageSquare, Megaphone, ScrollText, Users, X } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';
import { isSiteManager } from '@/lib/adminAccess';
import { roleLabel } from '@/lib/adminPermissions';
import { TeamChat, useAgentTeam } from '@/components/repair/AgentTeam';
import AnnouncePanel from '@/components/community/AnnouncePanel';
import WhatsAppLinkPanel from '@/components/community/WhatsAppLinkPanel';
import AdminTeam from './AdminTeam';
import AdminIncidents from './AdminIncidents';
import AdminPeople from './AdminPeople';
import AdminStats from './AdminStats';
import AdminLog from './AdminLog';
import { useMedia, useText } from './ui';
import './admin.css';
import { useBackClose } from '@/hooks/useBackClose';

const TABS = [
  { id: 'team', Icon: Bot, ar: 'الفريق', en: 'Team' },
  { id: 'incidents', Icon: Bug, ar: 'الأعطال', en: 'Incidents' },
  { id: 'people', Icon: Users, ar: 'الحسابات', en: 'Accounts' },
  { id: 'publish', Icon: Megaphone, ar: 'النشر', en: 'Post' },
  { id: 'stats', Icon: BarChart3, ar: 'الأرقام', en: 'Stats' },
  { id: 'log', Icon: ScrollText, ar: 'السجل', en: 'Log' },
];
// What the team can be asked from each part of the page.
const ASK = {
  team: { ar: ['ما الذي يحتاج انتباهي الآن؟', 'أصلح أهم عطل مفتوح', 'ما آخر ما نشره الفريق؟'], en: ['What needs my attention?', 'Fix the most important open error', 'What did the team publish last?'] },
  incidents: { ar: ['لخّص أعطال اليوم', 'أصلح أهم عطل مفتوح', 'أي الأعطال يمكن تجاهلها؟'], en: ['Summarise today’s incidents', 'Fix the most important open error', 'Which incidents can be ignored?'] },
  people: { ar: ['من يملك صلاحية الإدارة؟', 'هل توجد طلبات صلاحية؟'], en: ['Who has admin access?', 'Are there access requests?'] },
  publish: { ar: ['جهّز إعلانًا بآخر ما نشره الفريق'], en: ['Prepare an announcement about the latest changes'] },
  stats: { ar: ['كيف كان نشاط الموقع هذا الأسبوع؟'], en: ['How active was the site this week?'] },
  log: { ar: ['ماذا تغيّر في الإدارة مؤخرًا؟'], en: ['What changed in the admin page lately?'] },
};

/** The admin page. Every part of it can be run by talking to the team. */
export default function AdminConsole({ me, sections }) {
  const { lang, dir } = useLang();
  const L = useText();
  const k = lang === 'en' ? 'en' : 'ar';
  const manager = isSiteManager(me);
  const team = useAgentTeam(manager);
  const wide = useMedia('(min-width: 1024px)');
  const [params, setParams] = useSearchParams();
  const wanted = params.get('s');
  const tab = sections.includes(wanted) ? wanted : sections[0];
  const [chat, setChat] = useState(false);
  useBackClose(chat, () => setChat(false));
  const [requests, setRequests] = useState(0);
  const waiting = team.jobs.filter((j) => j.status === 'review').length + team.actions.filter((a) => a.status === 'proposed').length;

  const open = (id) => { setParams({ s: id }, { replace: true }); window.scrollTo({ top: 0 }); };
  const countRequests = useCallback(() => {
    if (!manager) return;
    supabase.from('permission_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending').then(({ count }) => setRequests(count || 0));
  }, [manager]);
  // An agent's confirmed action may have answered one.
  useEffect(countRequests, [countRequests, team.actions]);

  useEffect(() => {
    if (!chat) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setChat(false); };
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', onKey); };
  }, [chat]);

  const talk = () => {
    if (wide) document.querySelector('#admin-chat textarea')?.focus();
    else setChat(true);
  };
  const badge = { team: waiting, people: requests };
  const room = <TeamChat team={team} suggestions={ASK[tab][k]} autoFocus={!wide} className="min-h-0 flex-1" />;

  return (
    <div dir={dir} className="admin-room page-x pb-24 pt-4 text-white lg:pb-10">
      <div className={manager ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6' : ''}>
        <div className="min-w-0">
          <header className="mb-4 flex flex-wrap items-baseline gap-x-3">
            <h1 className="text-[22px] font-black leading-tight">{L('الإدارة', 'Admin')}</h1>
            <p className="text-[12.5px] text-white/65">{me.full_name || me.email}{L('، ', ', ')}{roleLabel(me.admin_role === 'user' ? 'admin' : me.admin_role, lang)}</p>
          </header>
          <nav aria-label={L('أقسام الإدارة', 'Admin sections')} className="sticky z-30 -mx-4 mb-5 grid auto-cols-fr grid-flow-col gap-0.5 bg-background px-2 py-2 sm:flex sm:gap-1 sm:px-4 lg:mx-0 lg:px-0" style={{ top: 'var(--header-offset)' }}>
            {TABS.filter((s) => sections.includes(s.id)).map(({ id, Icon, ...name }) => (
              <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => open(id)}
                className={`relative flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-black sm:h-11 sm:shrink-0 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-[13px] ${tab === id ? 'bg-white text-black' : 'text-white/70 hover:bg-white/[0.07]'}`}>
                <Icon size={17} />{name[k]}
                {badge[id] > 0 && <span className="absolute end-0 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-amber-400 px-1 text-[10.5px] sm:static font-black text-black">{badge[id]}</span>}
              </button>
            ))}
          </nav>
          {tab === 'team' && <AdminTeam team={team} requests={requests} onOpen={open} onTalk={talk} />}
          {tab === 'incidents' && <AdminIncidents />}
          {tab === 'people' && <AdminPeople key={me.id} me={me} onRequestsChanged={countRequests} />}
          {tab === 'publish' && <div className="space-y-4"><AnnouncePanel /><WhatsAppLinkPanel /></div>}
          {tab === 'stats' && <AdminStats />}
          {tab === 'log' && <AdminLog />}
        </div>

        {manager && wide && (
          <aside id="admin-chat" aria-label={L('محادثة الفريق', 'Talk to the team')} className="sticky flex flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0d0b0d]"
            style={{ top: 'calc(var(--header-offset) + 8px)', height: 'calc(100dvh - var(--header-offset) - 24px)' }}>
            <h2 className="border-b border-white/[0.09] px-4 py-3 text-[14px] font-black">{L('تحدث مع الفريق', 'Talk to the team')}</h2>
            {room}
          </aside>
        )}
      </div>

      {manager && !wide && createPortal(
        <div className="admin-room" dir={dir}>
          {!chat && (
            <div className="fixed inset-x-0 z-40 px-3" style={{ bottom: 'calc(var(--safe-bottom) + 82px)' }}>
              <button type="button" onClick={talk} className="mx-auto flex h-13 min-h-[52px] w-full max-w-[560px] items-center gap-3 rounded-2xl border border-white/20 bg-[#1c1519] px-4 text-start shadow-[0_12px_30px_rgba(0,0,0,.7)]">
                <MessageSquare size={18} className="shrink-0 text-[rgb(var(--team-ink))]" />
                <span className="flex-1 truncate text-[13.5px] font-bold text-white/85">{team.reading ? L('قائد الفريق يقرأ طلبك…', 'The team lead is reading…') : L('اطلب أي شيء من الفريق', 'Ask the team for anything')}</span>
              </button>
            </div>
          )}
          {chat && (
            <div role="dialog" aria-modal="true" aria-label={L('محادثة الفريق', 'Talk to the team')} className="fixed inset-0 z-[80] flex flex-col bg-[#0d0b0d] text-white" style={{ paddingTop: 'var(--safe-top)' }}>
              <div className="flex items-center border-b border-white/[0.09] ps-4">
                <h2 className="flex-1 text-[15px] font-black">{L('تحدث مع الفريق', 'Talk to the team')}</h2>
                <button type="button" onClick={() => setChat(false)} aria-label={L('إغلاق المحادثة', 'Close the conversation')} className="grid h-14 w-14 place-items-center text-white/75"><X size={20} /></button>
              </div>
              {room}
            </div>
          )}
        </div>, document.body)}
    </div>
  );
}
