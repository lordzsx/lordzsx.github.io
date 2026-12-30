import { useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, CheckCircle2, ChevronDown, Copy, Cpu, Loader2, Plus,
  RefreshCw, ShieldCheck, Trash2, Wrench, X,
} from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { currentManager } from '@/lib/siteAgents';
import AgentTeam from './AgentTeam';
import {
  CAPABILITIES, MAX_AGENTS, addCustomAgent, loadRoster, removeCustomAgent,
  runHealthCheck, runRepairAgent, runRepairTeam,
} from '@/lib/repairAgents';
import { useBackClose } from '@/hooks/useBackClose';

function statusTone(status) {
  if (status === 'fixed') return 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300';
  if (status === 'failed') return 'border-red-400/35 bg-red-400/10 text-red-300';
  if (status === 'running') return 'border-violet-400/35 bg-violet-400/10 text-violet-200';
  if (status === 'clean') return 'border-sky-400/25 bg-sky-400/10 text-sky-300';
  return 'border-white/10 bg-white/[0.035] text-white/45';
}

function statusLabel(status, lang) {
  const map = {
    idle: lang === 'en' ? 'Ready' : 'جاهز',
    running: lang === 'en' ? 'Working' : 'يعمل الآن',
    fixed: lang === 'en' ? 'Repaired' : 'أُصلح',
    clean: lang === 'en' ? 'Healthy' : 'سليم',
    failed: lang === 'en' ? 'Failed' : 'فشل',
  };
  return map[status] || status;
}

export default function RepairCenter({ open, onClose, initialIssue = '' }) {
  const { lang, dir } = useLang();
  const [roster, setRoster] = useState(() => loadRoster());
  const [results, setResults] = useState({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [health, setHealth] = useState(null);
  const [checking, setChecking] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [capability, setCapability] = useState('storage');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [ranAt, setRanAt] = useState(null);
  const [manager, setManager] = useState(false);
  const [tab, setTab] = useState('device');
  useBackClose(open, () => { if (!running) onClose?.(); });

  // Admins land in the team room; everyone else only sees this device's fixes.
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    currentManager().then((me) => {
      if (!live) return;
      setManager(!!me);
      setTab(me ? 'team' : 'device');
    });
    return () => { live = false; };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    setRoster(loadRoster());
    setError('');
    const onKey = (event) => { if (event.key === 'Escape' && !running) onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, running, onClose]);

  const summary = useMemo(() => {
    const list = Object.values(results);
    return {
      fixed: list.filter((r) => r.status === 'fixed').length,
      clean: list.filter((r) => r.status === 'clean').length,
      failed: list.filter((r) => r.status === 'failed').length,
    };
  }, [results]);

  const runOne = async (agent) => {
    setResults((prev) => ({ ...prev, [agent.id]: { status: 'running', summary: lang === 'en' ? 'Running…' : 'جارٍ التنفيذ…' } }));
    const result = await runRepairAgent(agent);
    setResults((prev) => ({ ...prev, [agent.id]: result }));
  };

  const runAll = async () => {
    if (running) return;
    setRunning(true);
    setError('');
    setProgress({ done: 0, total: roster.length, agent: null });
    const list = await runRepairTeam(({ agent, index, total }) => {
      setProgress({ done: index, total, agent });
      setResults((prev) => ({ ...prev, [agent.id]: { status: 'running', summary: lang === 'en' ? 'Running…' : 'جارٍ التنفيذ…' } }));
    });
    const next = {};
    for (const item of list) next[item.agent.id] = item;
    setResults(next);
    setProgress({ done: list.length, total: list.length, agent: null });
    setRanAt(new Date());
    setRunning(false);
  };

  const check = async () => {
    setChecking(true);
    setError('');
    try { setHealth(await runHealthCheck()); }
    catch (e) { setError(String(e?.message || e)); }
    finally { setChecking(false); }
  };

  const addAgent = () => {
    try {
      if (!name.trim()) throw new Error(lang === 'en' ? 'Give the agent a name first.' : 'اكتب اسم الوكيل أولًا.');
      addCustomAgent(name.trim(), capability);
      setRoster(loadRoster());
      setName('');
      setShowAdd(false);
    } catch (e) {
      setError(String(e?.message || e));
    }
  };

  const removeAgent = (id) => {
    removeCustomAgent(id);
    setRoster(loadRoster());
    setResults((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const copyReport = async () => {
    const lines = [
      `My Zord repair team — ${new Date().toISOString()}`,
      `Agents: ${roster.length}/${MAX_AGENTS}`,
      initialIssue ? `Issue: ${initialIssue}` : '',
      ...roster.map((agent) => {
        const r = results[agent.id];
        return `${agent.ar} [${agent.capability}] → ${r?.status || 'idle'} — ${r?.summary || ''}${r?.details ? ` (${r.details})` : ''}`;
      }),
      ...(health ? health.map((h) => `health ${h.id}: ${h.ok ? 'ok' : 'fail'} — ${h.value}`) : []),
    ].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard blocked */ }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[225] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center" dir={dir} role="dialog" aria-modal="true" aria-label={lang === 'en' ? 'Repair center' : 'مركز الإصلاح'}>
      <button type="button" aria-label={lang === 'en' ? 'Close' : 'إغلاق'} className="absolute inset-0" onClick={() => { if (!running) onClose?.(); }} />
      <div className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-violet-400/20 bg-[#09080f] text-white shadow-[0_-24px_90px_rgba(0,0,0,.8)] sm:max-h-[88dvh] sm:rounded-3xl">
        <header className="flex items-start gap-3 border-b border-white/[0.08] px-4 py-4 sm:px-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-violet-400/30 bg-violet-500/15 text-violet-200">
            <Cpu size={21} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-black">{lang === 'en' ? 'Repair team' : 'فريق الإصلاح'}</p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/45">
              {lang === 'en'
                ? (tab === 'team' ? 'AI agents that fix and change the site itself, for every user.' : 'Quick fixes for the data saved on this device.')
                : (tab === 'team' ? 'وكلاء ذكاء اصطناعي يصلحون الموقع نفسه ويعدّلونه لكل المستخدمين.' : 'إصلاحات سريعة للبيانات المحفوظة على هذا الجهاز.')}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={lang === 'en' ? 'Close' : 'إغلاق'} disabled={running}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-white/60 disabled:opacity-30">
            <X size={16} />
          </button>
        </header>

        {manager && (
          <div role="tablist" className="flex gap-1 border-b border-white/[0.07] px-4 py-2 sm:px-5">
            {[['team', lang === 'en' ? 'Site team' : 'فريق الموقع'], ['device', lang === 'en' ? 'This device' : 'هذا الجهاز']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`h-9 flex-1 rounded-xl text-[12px] font-black ${tab === id ? 'bg-violet-600 text-white' : 'text-white/55'}`}>{label}</button>
            ))}
          </div>
        )}
        {manager && tab === 'team' && (
          <AgentTeam key={initialIssue} className="h-[72dvh] flex-1" initialText={initialIssue ? `${lang === 'en' ? 'I got this error, fix it' : 'ظهر لي هذا العطل، أصلحوه'}:\n${initialIssue.slice(0, 600)}` : ''} />
        )}
        {tab === 'device' && (<>
        <div className="border-b border-white/[0.07] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={runAll} disabled={running}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-[11.5px] font-black text-white shadow-[0_12px_32px_-16px_rgba(139,92,246,.9)] disabled:opacity-45">
              {running ? <Loader2 size={15} className="animate-spin" /> : <Wrench size={15} />}
              {running ? (lang === 'en' ? 'Repairing…' : 'جارٍ الإصلاح…') : (lang === 'en' ? 'Repair now' : 'إصلاح فوري')}
            </button>
            <button type="button" onClick={check} disabled={checking}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-[11.5px] font-black text-white/70 disabled:opacity-45">
              {checking ? <Loader2 size={15} className="animate-spin" /> : <Activity size={15} />}
              {lang === 'en' ? 'Health check' : 'فحص شامل'}
            </button>
            <button type="button" onClick={copyReport}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-[11.5px] font-black text-white/60">
              {copied ? <CheckCircle2 size={15} className="text-emerald-400" /> : <Copy size={15} />}
              {copied ? (lang === 'en' ? 'Copied' : 'تم النسخ') : (lang === 'en' ? 'Copy report' : 'نسخ التقرير')}
            </button>
            <span className="ms-auto inline-flex h-10 items-center text-[10px] font-bold text-white/35">
              {ranAt ? `${lang === 'en' ? 'Last run' : 'آخر إصلاح'} ${ranAt.toLocaleTimeString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn')}` : ''}
            </span>
          </div>

          {progress && (
            <div className="mt-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-[width]" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
              </div>
              <p className="mt-1.5 text-[9.5px] font-bold text-white/35">
                {progress.agent ? `${progress.agent.ar} · ` : ''}{progress.done}/{progress.total}
              </p>
            </div>
          )}

          {initialIssue && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-[10px] leading-relaxed text-amber-100/75">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" />
              <span className="line-clamp-3">{initialIssue}</span>
            </div>
          )}

          {health && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {health.map((item) => (
                <span key={item.id} className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] font-black ${item.ok ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : 'border-amber-400/25 bg-amber-400/10 text-amber-200'}`}>
                  {item.ok ? <CheckCircle2 size={10} /> : <AlertTriangle size={10} />} {item.label}: {item.value}
                </span>
              ))}
            </div>
          )}
          {error && <p className="mt-2 text-[10px] font-bold text-rose-300">{error}</p>}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          <div className="grid gap-2 sm:grid-cols-2">
            {roster.map((agent) => {
              const result = results[agent.id];
              const status = result?.status || 'idle';
              return (
                <article key={agent.id} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
                  <div className="flex items-start gap-2">
                    <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${statusTone(status)}`}>
                      {status === 'running' ? <Loader2 size={15} className="animate-spin" /> : status === 'failed' ? <AlertTriangle size={15} /> : status === 'fixed' ? <Wrench size={15} /> : <ShieldCheck size={15} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-[11.5px] font-black text-white/90">{lang === 'en' ? agent.en : agent.ar}</h3>
                        {status !== 'idle' && <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[8px] font-black ${statusTone(status)}`}>{statusLabel(status, lang)}</span>}
                        {!agent.builtin && (
                          <button type="button" onClick={() => removeAgent(agent.id)} aria-label={lang === 'en' ? 'Remove' : 'إزالة'} className="ms-auto grid h-5 w-5 place-items-center rounded-md text-white/25 hover:bg-rose-500/10 hover:text-rose-300">
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                      <p className="mt-0.5 text-[9px] font-black uppercase tracking-[0.12em] text-violet-300/55">
                        {(CAPABILITIES[agent.capability] || {})[lang === 'en' ? 'en' : 'ar'] || agent.capability}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-white/40">
                        {lang === 'en' ? agent.descEn : agent.descAr}
                      </p>
                      {result?.summary && <p className={`mt-1.5 text-[9.5px] font-bold ${status === 'failed' ? 'text-rose-300' : status === 'fixed' ? 'text-emerald-300/85' : 'text-white/45'}`}>{result.summary}</p>}
                      {result?.details && <p className="mt-0.5 line-clamp-1 text-[8.5px] text-white/25" dir="ltr">{result.details}</p>}
                    </div>
                    <button type="button" onClick={() => runOne(agent)} disabled={running || status === 'running'}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45 disabled:opacity-30">
                      <RefreshCw size={12} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {roster.length < MAX_AGENTS && (
            <div className="mt-3 rounded-2xl border border-violet-400/20 bg-violet-500/[0.05]">
              <button type="button" onClick={() => setShowAdd((v) => !v)}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-[10.5px] font-black text-violet-200">
                <Plus size={14} /> {lang === 'en' ? 'Add a specialist' : 'إضافة وكيل متخصص'}
                <ChevronDown size={13} className={`ms-auto transition-transform ${showAdd ? 'rotate-180' : ''}`} />
              </button>
              {showAdd && (
                <div className="border-t border-white/[0.06] p-3">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input value={name} onChange={(e) => setName(e.target.value)}
                      placeholder={lang === 'en' ? 'Agent name (e.g. subtitle fixer)' : 'اسم الوكيل (مثال: مصلح الترجمة)'}
                      className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/25 px-3 text-[11px] font-bold text-white outline-none placeholder:text-white/25 focus:border-violet-400/50" />
                    <select value={capability} onChange={(e) => setCapability(e.target.value)}
                      className="h-10 rounded-xl border border-white/10 bg-[#111018] px-2 text-[10.5px] font-bold text-white/70 outline-none">
                      {Object.entries(CAPABILITIES).map(([id, labels]) => <option key={id} value={id}>{lang === 'en' ? labels.en : labels.ar}</option>)}
                    </select>
                    <button type="button" onClick={addAgent}
                      className="h-10 rounded-xl bg-violet-600 px-4 text-[10.5px] font-black text-white disabled:opacity-40">
                      {lang === 'en' ? 'Add' : 'إضافة'}
                    </button>
                  </div>
                  <p className="mt-2 text-[9px] text-white/30">
                    {lang === 'en'
                      ? 'Custom agents stay on this device and run the same instant local repair engine.'
                      : 'الوكلاء المخصصون يبقون على هذا الجهاز ويستخدمون نفس محرك الإصلاح الفوري.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {Object.keys(results).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 text-[9px] font-black">
              <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-emerald-300">{summary.fixed} {lang === 'en' ? 'repaired' : 'أُصلح'}</span>
              <span className="rounded-full border border-sky-400/20 bg-sky-400/10 px-2 py-1 text-sky-300">{summary.clean} {lang === 'en' ? 'healthy' : 'سليم'}</span>
              {summary.failed > 0 && <span className="rounded-full border border-rose-400/20 bg-rose-400/10 px-2 py-1 text-rose-300">{summary.failed} {lang === 'en' ? 'failed' : 'فشل'}</span>}
            </div>
          )}
        </div>
        </>)}
      </div>
    </div>
  );
}
