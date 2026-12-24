import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Loader2, RefreshCw, Search, ShieldCheck, WifiOff, XCircle } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';
import { copyText } from '@/lib/clipboard';
import { SendToTeamButton } from '@/components/repair/AgentTeam';
import migrationSql from '../../../supabase/migrations/20261224000000_app_error_reports.sql?raw';

const STATUSES = ['open', 'acknowledged', 'resolved', 'ignored'];
const STATUS_LABEL = {
  ar: { open: 'مفتوح', acknowledged: 'قيد المعالجة', resolved: 'تم الحل', ignored: 'متجاهل' },
  en: { open: 'Open', acknowledged: 'In progress', resolved: 'Resolved', ignored: 'Ignored' },
};
const CATEGORY_LABEL = {
  ar: { network: 'شبكة', build: 'بناء/تحميل', server: 'خادم', auth: 'حساب', data: 'بيانات', media: 'وسائط', reader: 'قارئ', permission: 'صلاحية', ui: 'واجهة', app: 'تطبيق', unknown: 'غير معروف' },
  en: { network: 'Network', build: 'Build/load', server: 'Server', auth: 'Auth', data: 'Data', media: 'Media', reader: 'Reader', permission: 'Permission', ui: 'UI', app: 'App', unknown: 'Unknown' },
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
      groups.set(key, { ...row, occurrences: Number(row.occurrences) || 1, ids: [row.id] });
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
      status: latestIsRow ? row.status : prev.status,
    });
  }
  return [...groups.values()].sort((a, b) => (
    new Date(b.last_seen || b.created_date || 0) - new Date(a.last_seen || a.created_date || 0)
  ));
}

export default function AdminErrors() {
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

  const tableMissing = /PGRST205|schema cache|does not exist/i.test(error);
  const labels = STATUS_LABEL[lang] || STATUS_LABEL.ar;
  const categories = CATEGORY_LABEL[lang] || CATEGORY_LABEL.ar;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/30 bg-white/[0.02] p-3">
        <div className="flex min-w-[180px] flex-1 items-center gap-2 rounded-xl border border-border/30 bg-black/20 px-2.5">
          <Search size={13} className="text-muted-foreground/50" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={lang === 'en' ? 'Search incidents…' : 'ابحث في الأعطال…'}
            className="h-9 min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none"
          />
        </div>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="h-9 rounded-xl border border-border/30 bg-[#171717] px-2 text-[11px] font-bold text-foreground outline-none"
        >
          <option value="all">{lang === 'en' ? 'All statuses' : 'كل الحالات'}</option>
          {STATUSES.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select>
        <button
          type="button"
          onClick={load}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-border/30 bg-white/[0.04] px-3 text-[11px] font-bold text-muted-foreground"
        >
          {loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
          {lang === 'en' ? 'Refresh' : 'تحديث'}
        </button>
        <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-black text-muted-foreground">
          {grouped.length}
        </span>
      </div>

      {error && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-3">
          <div className="flex items-start gap-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-amber-200">
                {tableMissing
                  ? (lang === 'en' ? 'Incident table is not installed yet' : 'جدول الأعطال غير مثبّت بعد')
                  : (lang === 'en' ? 'Could not load incidents' : 'تعذّر تحميل الأعطال')}
              </p>
              <p className="mt-0.5 break-words text-[10px] leading-relaxed text-amber-100/60">{error}</p>
              {tableMissing && (
                <>
                  <p className="mt-1 text-[10px] leading-relaxed text-amber-100/50">
                    {lang === 'en'
                      ? 'Run the migration once in Supabase SQL Editor. Reports will then arrive automatically from every user.'
                      : 'شغّل الترحيل مرة واحدة في Supabase SQL Editor. بعدها ستصل البلاغات تلقائياً من كل المستخدمين.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => copyText(migrationSql)}
                    className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 text-[10px] font-bold text-amber-100"
                  >
                    <Copy size={10} /> {lang === 'en' ? 'Copy migration SQL' : 'نسخ SQL الترحيل'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {!loading && !error && grouped.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border/30 bg-white/[0.02] py-12 text-center">
          <ShieldCheck size={30} className="text-emerald-400/40" />
          <p className="text-sm font-bold text-foreground">{lang === 'en' ? 'No incidents here' : 'لا توجد أعطال هنا'}</p>
          <p className="text-[11px] text-muted-foreground/60">
            {lang === 'en' ? 'The monitor is listening in the background.' : 'المراقب يعمل في الخلفية الآن.'}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {grouped.map((report) => {
          const triage = report.triage || {};
          const agent = triage.agentLabel?.[lang] || triage.agentLabel?.ar || triage.agent || 'triage-agent';
          const isOpen = openId === report.fingerprint;
          const isBusy = busyId === report.fingerprint;
          return (
            <div key={report.fingerprint} className="overflow-hidden rounded-2xl border border-border/30 bg-white/[0.025]">
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? '' : report.fingerprint)}
                className="flex w-full items-start gap-2.5 p-3 text-start"
              >
                <span className={`mt-0.5 rounded-lg border px-2 py-1 text-[9px] font-black ${SEVERITY_STYLE[report.severity] || SEVERITY_STYLE.error}`}>
                  {(report.category || 'app').toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[11.5px] font-bold leading-relaxed text-foreground">{report.message || 'Unknown error'}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[9px] text-muted-foreground/55">
                    <span>{categories[report.category] || report.category}</span>
                    <span>•</span>
                    <span>{report.route || '/'}</span>
                    <span>•</span>
                    <span>v{report.app_version || '?'}</span>
                    {report.occurrences > 1 && <><span>•</span><span>×{report.occurrences}</span></>}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-[9px] text-primary/70">
                    <ShieldCheck size={9} /> {agent}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-full border border-border/30 bg-black/20 px-2 py-0.5 text-[8.5px] font-black text-muted-foreground">
                    {labels[report.status] || report.status}
                  </span>
                  {report.severity === 'fatal' && <XCircle size={11} className="text-red-400" />}
                  {report.category === 'network' && <WifiOff size={11} className="text-amber-400" />}
                </div>
              </button>

              {isOpen && (
                <div className="space-y-3 border-t border-border/20 p-3">
                  <pre dir="ltr" className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/20 bg-black/30 p-2 text-[9px] leading-relaxed text-muted-foreground/75">
                    {reportText(report)}
                  </pre>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyReport(report)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/30 bg-white/[0.04] px-2.5 text-[10px] font-bold text-muted-foreground"
                    >
                      {copiedId === report.fingerprint ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                      {copiedId === report.fingerprint
                        ? (lang === 'en' ? 'Copied' : 'تم النسخ')
                        : (lang === 'en' ? 'Copy report' : 'نسخ البلاغ')}
                    </button>
                    <SendToTeamButton fingerprint={report.fingerprint} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2.5 text-[10px] font-bold text-violet-200 disabled:opacity-60" />
                    {STATUSES.map((next) => (
                      <button
                        key={next}
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(report, next)}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[10px] font-bold disabled:opacity-40 ${report.status === next ? 'border-primary/40 bg-primary/15 text-primary' : 'border-border/30 bg-white/[0.04] text-muted-foreground'}`}
                      >
                        {isBusy && report.status === next ? <Loader2 size={10} className="animate-spin" /> : null}
                        {labels[next]}
                      </button>
                    ))}
                  </div>
                  {triage.likelyCause && (
                    <div className="rounded-xl border border-border/20 bg-white/[0.02] p-2.5">
                      <p className="text-[10px] font-black text-foreground/75">
                        {lang === 'en' ? 'Likely cause' : 'السبب المحتمل'}
                      </p>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground/70">
                        {triage.likelyCause[lang] || triage.likelyCause.ar}
                      </p>
                      <p className="mt-2 text-[10px] font-black text-foreground/75">
                        {lang === 'en' ? 'Suggested next steps' : 'الخطوات المقترحة'}
                      </p>
                      <ul className="mt-1 space-y-1">
                        {(triage.steps?.[lang] || triage.steps?.ar || []).map((step) => (
                          <li key={step} className="flex gap-1.5 text-[10px] leading-relaxed text-muted-foreground/70">
                            <span className="text-primary">•</span><span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
