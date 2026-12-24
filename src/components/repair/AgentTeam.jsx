import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Bot, Check, ChevronDown, Clock3, ExternalLink, Loader2, RotateCcw, Send, ShieldAlert, Undo2, Upload, X,
} from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { TEAM, callTeam, loadTeam } from '@/lib/siteAgents';

const REPO = 'https://github.com/lordzsx/lordzsx.github.io';

const STATUS = {
  queued: { ar: 'في الانتظار', en: 'Waiting', tone: 'border-white/15 bg-white/[0.05] text-white/65' },
  running: { ar: 'يعمل الآن', en: 'Working', tone: 'border-violet-400/35 bg-violet-400/10 text-violet-200' },
  review: { ar: 'ينتظر موافقتك', en: 'Needs your approval', tone: 'border-amber-400/40 bg-amber-400/10 text-amber-200' },
  published: { ar: 'نُشر', en: 'Published', tone: 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300' },
  answered: { ar: 'لا يحتاج تعديلًا', en: 'No change needed', tone: 'border-sky-400/30 bg-sky-400/10 text-sky-300' },
  failed: { ar: 'لم ينجح', en: 'Failed', tone: 'border-red-400/35 bg-red-400/10 text-red-300' },
  rejected: { ar: 'أُلغي', en: 'Cancelled', tone: 'border-white/10 bg-white/[0.03] text-white/45' },
};
const STAGE = {
  thinking: { ar: 'يقرأ الكود ويكتب التعديل ويراجعه', en: 'Reading the code, writing and reviewing the change' },
  testing: { ar: 'يبني الموقع ويختبره في متصفح حقيقي', en: 'Building the site and testing it in a real browser' },
};
const FLAG = {
  sensitive_file: { ar: 'يمس ملفًا حساسًا', en: 'touches a sensitive file' },
  file_deleted: { ar: 'يحذف ملفًا', en: 'deletes a file' },
  test_changed: { ar: 'يغيّر اختبارًا', en: 'changes a test' },
  large_change: { ar: 'تعديل كبير', en: 'large change' },
  reviewer_unsure: { ar: 'المراجع طلب رأيك', en: 'the reviewer wants your opinion' },
  new_address: { ar: 'يضيف عنوانًا خارجيًا', en: 'adds an outside address' },
  address: { ar: 'يحتوي على رابط', en: 'contains a link' },
  network_call: { ar: 'يتصل بالشبكة', en: 'makes a network call' },
  session_access: { ar: 'يصل إلى جلسة الدخول', en: 'reads the sign-in session' },
};
const ERROR = {
  ai_quota: { ar: 'انتهى حد الذكاء الاصطناعي المجاني. يعيد المحاولة تلقائيًا بعد ساعة.', en: 'The free AI limit ran out. It retries by itself in an hour.' },
  ai_busy: { ar: 'خوادم الذكاء الاصطناعي مزدحمة الآن. يعيد المحاولة تلقائيًا بعد دقائق.', en: 'The AI servers are busy. It retries by itself in a few minutes.' },
  site_changed: { ar: 'تغيّر الموقع أثناء العمل، فيعيد الفريق المحاولة على النسخة الجديدة.', en: 'The site changed meanwhile, so the team is redoing it on the new version.' },
  site_changed_since_review: { ar: 'تغيّر الموقع بعد كتابة هذا التعديل، فلم يعد ينطبق. اطلبه من جديد.', en: 'The site changed after this was written, so it no longer applies. Ask for it again.' },
  later_changes_conflict: { ar: 'توجد تعديلات أحدث على الأسطر نفسها، فلا يمكن التراجع تلقائيًا.', en: 'Newer changes touch the same lines, so it cannot be undone automatically.' },
  checks_failed: { ar: 'لم يجتز التعديل البناء أو الاختبارات.', en: 'The change did not pass the build or tests.' },
  rate_limited: { ar: 'رسائل كثيرة خلال دقيقة. انتظر قليلًا.', en: 'Too many messages in a minute. Wait a moment.' },
  state_changed: { ar: 'تغيّرت حالة المهمة. حدّث الصفحة.', en: 'The job already changed. Refresh.' },
  forbidden: { ar: 'هذا متاح للمسؤولين فقط.', en: 'Admins only.' },
};
const SUGGESTIONS = {
  ar: ['ما الأعطال التي ظهرت اليوم؟', 'أصلح أهم عطل مفتوح', 'ما آخر ما نشره الفريق؟'],
  en: ['What failed today?', 'Fix the most important open error', 'What did the team publish last?'],
};

function Toggle({ on, busy, label, hint, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={busy} onClick={() => onChange(!on)} title={hint}
      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-start disabled:opacity-50">
      <span dir="ltr" className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-white/20'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-[left] ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-black leading-snug text-white/85 sm:text-[11.5px]">{label}</span>
        <span className="hidden text-[10px] leading-snug text-white/45 sm:block">{hint}</span>
      </span>
    </button>
  );
}

function Patch({ text }) {
  return (
    <pre dir="ltr" className="mt-2 max-h-72 overflow-auto rounded-xl border border-white/10 bg-black/50 p-2.5 text-left font-mono text-[10px] leading-relaxed">
      {text.split('\n').map((line, i) => (
        <span key={i} className={`block min-w-max whitespace-pre ${line.startsWith('+') ? 'bg-emerald-500/10 text-emerald-300' : line.startsWith('-') ? 'bg-red-500/10 text-red-300' : line.startsWith('@@') ? 'text-violet-300' : 'text-white/55'}`}>{line || ' '}</span>
      ))}
    </pre>
  );
}

function JobCard({ job, undone, lang, busy, onAction }) {
  const [open, setOpen] = useState(false);
  const pick = (entry, fallback = '') => entry?.[lang === 'en' ? 'en' : 'ar'] || fallback;
  const status = STATUS[job.status] || STATUS.queued;
  const button = 'inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[11.5px] font-black disabled:opacity-40';
  const flags = (job.flags || []).map((f) => pick(FLAG[f], f.replace(/_/g, ' ')));
  return (
    <article className="rounded-2xl border border-white/[0.09] bg-white/[0.03] p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-[12.5px] font-black leading-snug text-white/90">{job.title}</h3>
          <p className="mt-0.5 text-[10.5px] font-bold text-violet-300/80">{pick(TEAM[job.agent], job.agent)}</p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black ${status.tone}`}>
          {job.status === 'running' && <Loader2 size={10} className="animate-spin" />}
          {job.status === 'queued' && <Clock3 size={10} />}
          {pick(status)}
        </span>
      </div>
      {job.status === 'running' && <p className="mt-2 text-[11px] text-white/55">{pick(STAGE[job.stage], '…')}</p>}
      {job.summary && !['queued', 'running'].includes(job.status) && <p className="mt-2 whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-white/70">{job.summary}</p>}
      {job.error && <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-200/80"><AlertTriangle size={12} className="mt-0.5 shrink-0" />{pick(ERROR[job.error], job.error)}</p>}
      {job.status === 'review' && flags.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-200/90">
          <ShieldAlert size={13} className="mt-0.5 shrink-0" />
          {lang === 'en' ? 'Held because it ' : 'توقف قبل النشر لأنه: '}{flags.join(lang === 'en' ? ', ' : '، ')}
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2 empty:hidden">
        {job.status === 'review' && (
          <button type="button" disabled={busy} onClick={() => onAction('publish', job)} className={`${button} bg-emerald-600 text-white`}><Upload size={13} />{lang === 'en' ? 'Publish' : 'انشر'}</button>
        )}
        {['review', 'queued'].includes(job.status) && (
          <button type="button" disabled={busy} onClick={() => onAction('reject', job)} className={`${button} border border-white/10 bg-white/[0.04] text-white/65`}><X size={13} />{lang === 'en' ? 'Cancel' : 'ألغِ'}</button>
        )}
        {job.status === 'failed' && (
          <button type="button" disabled={busy} onClick={() => onAction('retry', job)} className={`${button} border border-white/10 bg-white/[0.04] text-white/75`}><RotateCcw size={13} />{lang === 'en' ? 'Try again' : 'حاول مجددًا'}</button>
        )}
        {job.status === 'published' && job.kind !== 'rollback' && !undone && (
          <button type="button" disabled={busy} onClick={() => onAction('rollback', job)} className={`${button} border border-white/10 bg-white/[0.04] text-white/75`}><Undo2 size={13} />{lang === 'en' ? 'Undo' : 'تراجع'}</button>
        )}
        {job.commit_sha && (
          <a href={`${REPO}/commit/${job.commit_sha}`} target="_blank" rel="noreferrer" className={`${button} text-white/50`}><ExternalLink size={12} />GitHub</a>
        )}
        {job.patch && job.status !== 'queued' && (
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`${button} ms-auto text-white/55`}>
            {lang === 'en' ? 'Code changes' : 'تغييرات الكود'}<ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {open && job.patch && <Patch text={job.patch} />}
    </article>
  );
}

/** The admins' room: talk to the team, follow its work, approve or undo it. */
export default function AgentTeam({ initialText = '', className = '' }) {
  const { lang, dir } = useLang();
  const [data, setData] = useState({ messages: [], jobs: [], settings: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [text, setText] = useState(initialText);
  const [pendingText, setPendingText] = useState('');
  const [busyJob, setBusyJob] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const endRef = useRef(null);
  const say = useCallback((e) => {
    const entry = ERROR[e?.code];
    setError(entry ? entry[lang === 'en' ? 'en' : 'ar'] : (lang === 'en' ? 'Could not reach the team. Try again.' : 'تعذّر الوصول إلى الفريق. حاول مجددًا.'));
  }, [lang]);

  const refresh = useCallback(async () => {
    const next = await loadTeam();
    setData(next);
    return next;
  }, []);

  useEffect(() => { refresh().catch(say).finally(() => setLoading(false)); }, [refresh, say]);

  // Quick while work is under way, relaxed otherwise, silent in the background.
  const active = data.jobs.some((j) => ['queued', 'running'].includes(j.status));
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh().catch(() => {});
    }, active ? 5000 : 20000);
    return () => clearInterval(timer);
  }, [active, refresh]);

  // Newest last: messages, with every job at the moment it was created.
  const feed = useMemo(() => [
    ...data.messages.filter((m) => !m.job_id).map((m) => ({ type: 'message', at: m.created_at, id: m.id, item: m })),
    ...data.jobs.map((j) => ({ type: 'job', at: j.created_at, id: j.id, item: j })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at)), [data]);
  const undone = useMemo(() => new Set(data.jobs.filter((j) => j.source_job && !['failed', 'rejected'].includes(j.status)).map((j) => j.source_job)), [data.jobs]);

  const lastId = feed[feed.length - 1]?.id;
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [lastId, pendingText]);

  const send = async (value = text) => {
    const message = value.trim();
    if (!message || pendingText) return;
    setError('');
    setPendingText(message);
    setText('');
    try {
      await callTeam('send', { text: message });
      await refresh();
    } catch (e) {
      // The reply may only have been slow: keep the text unless it was saved.
      const next = await refresh().catch(() => null);
      if (!next?.messages.slice(-4).some((m) => m.author === 'admin' && m.text === message)) setText(message);
      say(e);
    } finally { setPendingText(''); }
  };

  const act = async (action, job) => {
    setBusyJob(job.id);
    setError('');
    try { await callTeam(action, { job_id: job.id }); } catch (e) { say(e); }
    await refresh().catch(() => {});
    setBusyJob('');
  };

  const saveSetting = async (patch) => {
    setSavingSettings(true);
    setError('');
    try {
      const { settings } = await callTeam('settings', patch);
      setData((prev) => ({ ...prev, settings }));
    } catch (e) { say(e); }
    setSavingSettings(false);
  };

  const { settings } = data;
  return (
    <div className={`flex min-h-0 flex-col ${className}`} dir={dir}>
      {settings && (
        <div className="flex gap-2 border-b border-white/[0.07] px-4 py-2.5">
          <Toggle on={settings.auto_fix} busy={savingSettings} onChange={(v) => saveSetting({ auto_fix: v })}
            label={lang === 'en' ? 'Fix new errors by itself' : 'إصلاح الأعطال تلقائيًا'}
            hint={lang === 'en' ? `As soon as a user hits one · up to ${settings.daily_limit} a day` : `فور ظهورها عند أي مستخدم · حتى ${settings.daily_limit} يوميًا`} />
          <Toggle on={settings.auto_publish} busy={savingSettings} onChange={(v) => saveSetting({ auto_publish: v })}
            label={lang === 'en' ? 'Publish without asking' : 'النشر دون انتظار موافقتي'}
            hint={lang === 'en' ? 'Only after every check passes' : 'فقط بعد اجتياز كل الفحوص'} />
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        {loading && <div className="flex justify-center py-10"><Loader2 size={22} className="animate-spin text-violet-300" /></div>}
        {!loading && feed.length === 0 && !pendingText && (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Bot size={30} className="text-violet-300/60" />
            <p className="text-sm font-black text-white/85">{lang === 'en' ? 'Tell the team what to fix or change' : 'اطلب من الفريق أي إصلاح أو تعديل'}</p>
            <p className="max-w-sm text-[11.5px] leading-relaxed text-white/50">
              {lang === 'en' ? 'They edit the site’s own files, test the result and publish it for everyone.' : 'يعدّلون ملفات الموقع نفسها، ويختبرون النتيجة، ثم ينشرونها لكل المستخدمين.'}
            </p>
          </div>
        )}
        {feed.map(({ type, id, item }) => (type === 'job'
          ? <JobCard key={id} job={item} undone={undone.has(id)} lang={lang} busy={busyJob === id} onAction={act} />
          : (
            <div key={id} className={`flex ${item.author === 'admin' ? 'justify-start' : 'justify-end'}`}>
              <div className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 ${item.author === 'admin' ? 'bg-violet-600 text-white' : 'border border-white/[0.08] bg-white/[0.05] text-white/85'}`}>
                <p className={`mb-0.5 text-[10px] font-black ${item.author === 'admin' ? 'text-white/70' : 'text-violet-300'}`}>
                  {item.author === 'admin' ? item.user_name : TEAM[item.agent]?.[lang === 'en' ? 'en' : 'ar']}
                </p>
                <p dir="auto" className="whitespace-pre-wrap break-words text-[12.5px] leading-relaxed">{item.text}</p>
              </div>
            </div>
          )))}
        {pendingText && (
          <>
            <div className="flex justify-start"><p dir="auto" className="max-w-[86%] whitespace-pre-wrap break-words rounded-2xl bg-violet-600/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-white">{pendingText}</p></div>
            <p className="flex items-center justify-end gap-1.5 text-[11px] text-white/50"><Loader2 size={12} className="animate-spin" />{lang === 'en' ? 'The team lead is reading…' : 'قائد الفريق يقرأ طلبك…'}</p>
          </>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-white/[0.08] px-4 pt-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {error && <p role="alert" className="mb-2 text-[11.5px] font-bold text-rose-300">{error}</p>}
        {feed.length < 3 && !text && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {SUGGESTIONS[lang === 'en' ? 'en' : 'ar'].map((s) => (
              <button key={s} type="button" disabled={!!pendingText} onClick={() => send(s)} className="rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1.5 text-[11px] font-bold text-violet-200 disabled:opacity-40">{s}</button>
            ))}
          </div>
        )}
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={text.length > 60 || text.includes('\n') ? 4 : 1} maxLength={4000} dir="auto"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }}
            aria-label={lang === 'en' ? 'Message the team' : 'رسالة إلى الفريق'}
            placeholder={lang === 'en' ? 'What should be fixed or changed?' : 'ما الذي تريد إصلاحه أو تغييره؟'}
            className="min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-white/10 bg-black/30 px-3.5 py-3 text-base leading-snug text-white outline-none placeholder:text-white/35 focus:border-violet-400/60 sm:text-[13px]" />
          <button type="submit" disabled={!text.trim() || !!pendingText} aria-label={lang === 'en' ? 'Send' : 'إرسال'}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-600 text-white disabled:opacity-35">
            {pendingText ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} className="rtl:-scale-x-100" />}
          </button>
        </form>
      </div>
    </div>
  );
}

/** For lists of error reports: hand one straight to its specialist. */
export function SendToTeamButton({ fingerprint, className = '' }) {
  const { lang } = useLang();
  const [state, setState] = useState('idle');
  const send = async () => {
    setState('busy');
    try { await callTeam('fix_incident', { fingerprint }); setState('sent'); } catch { setState('failed'); }
  };
  const label = {
    idle: lang === 'en' ? 'Send to the repair team' : 'أرسله إلى فريق الإصلاح',
    busy: lang === 'en' ? 'Sending…' : 'جارٍ الإرسال…',
    sent: lang === 'en' ? 'The team has it' : 'استلمه الفريق',
    failed: lang === 'en' ? 'Not sent. Try again' : 'لم يُرسل. حاول مجددًا',
  }[state];
  return (
    <button type="button" onClick={send} disabled={state === 'busy' || state === 'sent'} className={className}>
      {state === 'busy' ? <Loader2 size={11} className="animate-spin" /> : state === 'sent' ? <Check size={11} /> : <Bot size={11} />}{label}
    </button>
  );
}
