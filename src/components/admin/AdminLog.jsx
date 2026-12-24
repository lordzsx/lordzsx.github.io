import { useMemo, useState } from 'react';
import { Bot, Search, User } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';
import { formatRelativeTime } from '@/lib/relativeTime';
import { Empty, Failed, Loading, field, plate, useLoad, useText } from './ui';

const ACTIONS = {
  ROLE_CHANGED: { ar: 'غيّر دور حساب', en: 'Changed a role' },
  PERMISSION_CHANGED: { ar: 'غيّر صلاحيات حساب', en: 'Changed permissions' },
  USER_SUSPENDED: { ar: 'غيّر حالة حساب', en: 'Changed an account’s status' },
  REQUEST_REVIEWED: { ar: 'رد على طلب صلاحية', en: 'Answered an access request' },
  INCIDENT_STATUS: { ar: 'حدّث حالة عطل', en: 'Updated an incident' },
  announce: { ar: 'نشر إعلانًا', en: 'Posted an announcement' },
  agent_change_requested: { ar: 'طلب تعديلًا من الفريق', en: 'Asked the team for a change' },
  agent_incident_requested: { ar: 'أرسل عطلًا إلى الفريق', en: 'Sent an incident to the team' },
  agent_settings_changed: { ar: 'غيّر إعدادات الفريق', en: 'Changed the team’s settings' },
  agent_job_publish: { ar: 'وافق على نشر تعديل', en: 'Approved a change' },
  agent_job_reject: { ar: 'ألغى مهمة', en: 'Cancelled a job' },
  agent_job_retry: { ar: 'أعاد مهمة', en: 'Retried a job' },
  agent_job_rollback: { ar: 'تراجع عن تعديل', en: 'Undid a change' },
  agent_action_confirmed: { ar: 'أكّد إجراءً جهّزه الفريق', en: 'Confirmed an action the team prepared' },
  agent_action_dismissed: { ar: 'ألغى إجراءً جهّزه الفريق', en: 'Cancelled an action the team prepared' },
};

async function loadLog() {
  const { data, error } = await supabase.from('audit_log').select('*').order('created_date', { ascending: false }).limit(300);
  if (error) throw error;
  return data;
}

export default function AdminLog() {
  const { lang } = useLang();
  const L = useText();
  const { data, failed, reload } = useLoad(loadLog);
  const [q, setQ] = useState('');
  const [who, setWho] = useState('all');
  const viaTeam = (row) => row.source === 'site-agents';
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data || []).filter((row) => (who === 'all' || (who === 'failed' ? row.result !== 'success' : viaTeam(row)))
      && (!needle || [ACTIONS[row.action]?.ar, ACTIONS[row.action]?.en, row.action, row.actor_email, row.target_label, row.changes].join(' ').toLowerCase().includes(needle)));
  }, [data, q, who]);
  if (!data) return failed ? <Failed onRetry={reload} /> : <Loading />;
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1"><Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-white/50" />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label={L('ابحث في السجل', 'Search the log')} placeholder={L('ابحث باسم أو إجراء', 'Search a name or an action')} className={`${field} w-full ps-9`} /></label>
        <select value={who} onChange={(e) => setWho(e.target.value)} aria-label={L('تصفية', 'Filter')} className={`${field} bg-[#131013]`}>
          <option value="all">{L('كل الإجراءات', 'All actions')}</option>
          <option value="team">{L('عبر الفريق', 'Through the team')}</option>
          <option value="failed">{L('لم تنجح', 'Not successful')}</option>
        </select>
      </div>
      {!rows.length ? <Empty>{L('لا إجراءات تطابق البحث.', 'No actions match.')}</Empty> : (
        <ul className={`${plate} divide-y divide-white/[0.07]`}>
          {rows.map((row) => {
            const Icon = viaTeam(row) ? Bot : User;
            return (
              <li key={row.id} className="flex gap-3 px-3.5 py-3">
                <Icon size={16} className="mt-1 shrink-0 text-white/55" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-black text-white/90">{ACTIONS[row.action]?.[lang === 'en' ? 'en' : 'ar'] || row.action}{row.result && row.result !== 'success' && <span className="ms-2 text-[12px] text-rose-300">{L('لم ينجح', 'Failed')}</span>}</p>
                  {(row.target_label || row.changes) && <p dir="auto" className="zord-title mt-0.5 break-words text-[12.5px] text-white/75">{[row.target_label, row.changes].filter(Boolean).join(lang === 'en' ? ', ' : '، ')}</p>}
                  <p className="mt-0.5 break-all text-[12px] text-white/55">{row.actor_email}</p>
                </div>
                <time dateTime={row.created_date} title={new Date(row.created_date).toLocaleString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn')} className="shrink-0 text-[12px] text-white/55">{formatRelativeTime(row.created_date, lang)}</time>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-center text-[12px] text-white/55">{L('لا يمكن تعديل السجل أو حذفه من الموقع.', 'The log cannot be edited or deleted from the site.')}</p>
    </div>
  );
}
