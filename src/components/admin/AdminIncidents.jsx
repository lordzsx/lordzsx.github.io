import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Loader2, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';
import { formatRelativeTime } from '@/lib/relativeTime';
import { copyText } from '@/lib/clipboard';
import { logAudit } from '@/lib/auditLog';
import { TEAM } from '@/lib/siteAgents';
import { Failed, plate, field, quiet, strong } from './ui';
import { SendToTeamButton } from '@/components/repair/AgentTeam';

const STATUSES = ['open', 'acknowledged', 'resolved', 'ignored'];
const STATUS_LABEL = {
  ar: { open: 'مفتوح', acknowledged: 'قيد المعالجة', resolved: 'تم الحل', ignored: 'متجاهل' },
  en: { open: 'Open', acknowledged: 'In progress', resolved: 'Resolved', ignored: 'Ignored' },
};
const CATEGORY_LABEL = {
  ar: { network: 'شبكة', build: 'بناء/تحميل', server: 'خادم', auth: 'حساب', data: 'بيانات', media: 'وسائط', reader: 'قارئ', permission: 'صلاحية', ui: 'واجهة', app: 'تطبيق', unknown: 'غير معروف', report: 'بلاغ مستخدم' },
  en: { network: 'Network', build: 'Build/load', server: 'Server', auth: 'Auth', data: 'Data', media: 'Media', reader: 'Reader', permission: 'Permission', ui: 'UI', app: 'App', unknown: 'Unknown', report: 'User report' },
};
const SEVERITY_STYLE = {
  fatal: 'border-red-500/40 bg-red-500/10 text-red-300',
  error: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  warning: 'border-amber-500/35 bg-amber-500/10 text-amber-200',
  info: 'border-white/15 bg-white/[0.04] text-white/60',
};

function reportText(report) {
  const triage = report.triage || {};
  return [
    'My Zord incident report',
    `Fingerprint: ${report.fingerprint || ''}`,
    `Status: ${report.status || ''}`,
    `Category: ${report.category || ''}`,
    `Assigned agent: ${triage.agent || ''}`,
    `Route: ${report.route || ''}`,
    `Version: ${report.app_version || ''}`,
    `Language: ${report.language || ''}`,
    `Online: ${report.online ?? 'unknown'}`,
    `Time: ${report.last_seen || report.created_date || ''}`,
    `Occurrences: ${report.occurrences || 1}`,
    `Report id: ${report.id || ''}`,
    `URL: ${report.url || ''}`,
    `User agent: ${report.user_agent || ''}`,
    '',
    'Message:',
    report.message || '',
    '',
    'Stack:',
    report.stack || '',
    '',
    'Component stack:',
    report.component_stack || '',
    '',
    'Context:',
    JSON.stringify(report.context || {}, null, 2),
    '',
    'Triage:',
    JSON.stringify(triage, null, 2),
  ].join('\n');
}

function mergeReports(rows) {
  const groups = new Map();
  for (const row of rows || []) {
    const key = row.fingerprint || row.id;
    const prev = groups.get(key);
    if (!prev) {
      groups.set(key, { ...row, occurrences: Number(row.occurrences) || 1, ids: [row.id], notes: [row.context?.note].filter(Boolean) });
      continue;
    }
    const last = new Date(row.last_seen || row.created_date || 0).getTime();
    const prevLast = new Date(prev.last_seen || prev.created_date || 0).getTime();
    const latestIsRow = last >= prevLast;
    groups.set(key, {
      ...prev,
      ...(latestIsRow ? row : {}),
      occurrences: (Number(prev.occurrences) || 1) + (Number(row.occurrences) || 1),
      ids: [...(prev.ids || []), row.id],
      notes: [...prev.notes, row.context?.note].filter(Boolean),
      status: latestIsRow ? row.status : prev.status,
    });
  }
  return [...groups.values()].sort((a, b) => (
    new Date(b.last_seen || b.created_date || 0) - new Date(a.last_seen || a.created_date || 0)
  ));
}

export default function AdminIncidents() {
  const { lang } = useLang();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('open');
  const [openId, setOpenId] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: queryError } = await supabase
        .from('app_error_reports')
        .select('*')
        .order('last_seen', { ascending: false })
        .limit(300);
      if (queryError) throw queryError;
      setRows(data || []);
    } catch (err) {
      setRows([]);
      setError(err?.message || String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const grouped = useMemo(() => {
    const list = mergeReports(rows);
    const q = query.trim().toLowerCase();
    return list.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      if (!q) return true;
      return [row.message, row.route, row.category, row.fingerprint, row.triage?.agent]
        .filter(Boolean).some((value) => String(value).toLowerCase().includes(q));
    });
  }, [rows, query, status]);

  const updateStatus = async (report, nextStatus) => {
    setBusyId(report.fingerprint);
    setError('');
    try {
      const payload = {
        status: nextStatus,
        resolved_at: nextStatus === 'resolved' ? new Date().toISOString() : null,
        updated_date: new Date().toISOString(),
      };
      const { error: updateError } = await supabase
        .from('app_error_reports')
        .update(payload)
        .eq('fingerprint', report.fingerprint);
      if (updateError) throw updateError;
      logAudit({ action: 'INCIDENT_STATUS', targetType: 'incident', targetId: report.fingerprint, targetLabel: String(report.message || '').slice(0, 120), changes: `${report.status} > ${nextStatus}` });
      setRows((prev) => prev.map((row) => (
        row.fingerprint === report.fingerprint ? { ...row, ...payload } : row
      )));
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusyId('');
    }
  };

  const copyReport = async (report) => {
    const ok = await copyText(reportText(report));
    if (ok) {
      setCopiedId(report.fingerprint);
      setTimeout(() => setCopiedId(''), 1600);
    }
  };

  const labels = STATUS_LABEL[lang] || STATUS_LABEL.ar;
  const categories = CATEGORY_LABEL[lang] || CATEGORY_LABEL.ar;
  const en = lang === 'en';

  if (error && !rows.length) return <Failed onRetry={load} />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-white/50" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label={en ? 'Search incidents' : 'ابحث في الأعطال'} placeholder={en ? 'Search a message or a page' : 'ابحث برسالة أو صفحة'} className={`${field} w-full ps-9`} />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={en ? 'Status' : 'الحالة'} className={`${field} flex-1 bg-[#131013] sm:flex-none`}>
          <option value="all">{en ? 'All statuses' : 'كل الحالات'}</option>
          {STATUSES.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select>
        <button type="button" onClick={load} aria-label={en ? 'Refresh' : 'تحديث'} className={quiet}>{loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}</button>
      </div>
      {error && <p role="alert" className="text-[12.5px] font-bold text-rose-300">{en ? 'The change was not saved. Try again.' : 'لم يُحفظ التغيير. حاول مجددًا.'}</p>}

      {!loading && grouped.length === 0 && (
        <div className={`${plate} flex flex-col items-center gap-2 px-4 py-12 text-center`}>
          <ShieldCheck size={28} className="text-emerald-400" />
          <p className="text-[13px] font-bold text-white/85">{en ? 'No incidents here' : 'لا توجد أعطال هنا'}</p>
        </div>
      )}

      <ul className="space-y-2.5">
        {grouped.map((report) => {
          const triage = report.triage || {};
          const isOpen = openId === report.fingerprint;
          const isBusy = busyId === report.fingerprint;
          return (
            <li key={report.fingerprint} className={plate}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? '' : report.fingerprint)} className="flex w-full items-start gap-3 p-3.5 text-start">
                <span className="min-w-0 flex-1">
                  <span dir={report.category === 'report' ? 'auto' : 'ltr'} className="zord-title text-start line-clamp-2 break-words text-[13px] font-bold leading-relaxed text-white/90">{report.message || (en ? 'No message' : 'بلا رسالة')}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/65">
                    <span className={`rounded-md border px-1.5 py-0.5 font-bold ${SEVERITY_STYLE[report.severity] || SEVERITY_STYLE.error}`}>{categories[report.category] || report.category}</span>
                    <span dir="ltr" className="break-all">{report.route || '/'}</span>
                    {report.occurrences > 1 && <span>{en ? `${report.occurrences} times` : `تكرر ${report.occurrences}`}</span>}
                    <span>{formatRelativeTime(report.last_seen, lang)}</span>
                  </span>
                </span>
                <span className="shrink-0 text-[12px] font-bold text-white/70">{labels[report.status] || report.status}</span>
              </button>
              {isOpen && (
                <div className="space-y-3 border-t border-white/[0.08] p-3.5">
                  <div className="flex flex-wrap gap-2">
                    {report.category === 'report'
                      ? <Link to={report.route || '/'} className={strong}>{en ? 'Open the work' : 'افتح صفحة العمل'}</Link>
                      : <SendToTeamButton fingerprint={report.fingerprint} className={strong} />}
                    <select value={report.status} disabled={isBusy} onChange={(e) => updateStatus(report, e.target.value)} aria-label={en ? 'Change status' : 'غيّر الحالة'} className={`${field} bg-[#131013]`}>
                      {STATUSES.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
                    </select>
                    <button type="button" onClick={() => copyReport(report)} className={quiet}>
                      {copiedId === report.fingerprint ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                      {copiedId === report.fingerprint ? (en ? 'Copied' : 'تم النسخ') : (en ? 'Copy report' : 'انسخ البلاغ')}
                    </button>
                  </div>
                  {report.category === 'report' && report.notes.map((note, i) => <p key={i} dir="auto" className="rounded-xl bg-white/[0.05] px-3 py-2.5 text-start text-[13.5px] leading-relaxed text-white/90">{note}</p>)}
                  {TEAM[triage.agent] && <p className="text-[12.5px] text-white/75">{en ? 'Goes to' : 'يذهب إلى'}: {TEAM[triage.agent][en ? 'en' : 'ar']}</p>}
                  {triage.likelyCause && <p className="text-[12.5px] leading-relaxed text-white/75">{en ? 'Likely cause' : 'السبب المحتمل'}: {triage.likelyCause[lang] || triage.likelyCause.ar}</p>}
                  <pre dir="ltr" className="selectable max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black/50 p-3 text-left text-[11px] leading-relaxed text-white/70">{reportText(report)}</pre>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
