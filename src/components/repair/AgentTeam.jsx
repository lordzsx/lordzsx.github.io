import { enterToSend } from '@/lib/enterToSend';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Bot, Check, ChevronDown, Clock3, Copy, ExternalLink, Bug, Loader2, Megaphone, RotateCcw, Send, Settings2, ShieldAlert, Undo2, Upload,
  Paperclip, Sparkles, UserCheck, UserCog, UserX, X,
} from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { copyText } from '@/lib/clipboard';
import { roleLabel } from '@/lib/adminPermissions';
import { TEAM, callTeam, loadTeam } from '@/lib/siteAgents';
import { ACCEPT, MAX_FILES, uploadFile } from '@/lib/teamWorkspace';
import ConversationBar from './ConversationBar';
import { FileList } from './ChatFiles';

/** Copies one message, the admin's own or an agent's. */
function CopyButton({ text, className = '' }) {
  const { lang } = useLang();
  const [state, setState] = useState('');
  useEffect(() => {
    if (!state) return undefined;
    const timer = setTimeout(() => setState(''), 1800);
    return () => clearTimeout(timer);
  }, [state]);
  const label = { '': lang === 'en' ? 'Copy' : 'نسخ', done: lang === 'en' ? 'Copied' : 'نُسخ', failed: lang === 'en' ? 'Not copied' : 'لم يُنسخ' }[state];
  return (
    <button type="button" onClick={async () => setState((await copyText(text)) ? 'done' : 'failed')} aria-live="polite"
      className={`relative inline-flex shrink-0 items-center gap-1 text-[11px] font-bold before:absolute before:-inset-x-3 before:-inset-y-3 before:content-[''] ${className}`}>
      {state === 'done' ? <Check size={13} /> : <Copy size={13} />}{label}
    </button>
  );
}

const REPO = 'https://github.com/lordzsx/lordzsx.github.io';

const STATUS = {
  queued: { ar: 'في الانتظار', en: 'Waiting', tone: 'border-white/15 bg-white/[0.05] text-white/65' },
  running: { ar: 'يعمل الآن', en: 'Working', tone: 'border-[rgb(var(--team)/0.35)] bg-[rgb(var(--team)/0.1)] text-[rgb(var(--team-ink))]' },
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
  rank: { ar: 'لا يمكنك إدارة حسابك أو حساب برتبة مساوية لرتبتك أو أعلى منها.', en: 'You cannot manage your own account, or one at or above your rank.' },
  expired: { ar: 'مضى على هذا الإجراء أكثر من يوم. اطلبه من جديد.', en: 'This was prepared more than a day ago. Ask for it again.' },
  server_error: { ar: 'حدث خطأ في الخادم ولم يكتمل الإجراء.', en: 'The server hit an error and the action did not finish.' },
  not_found: { ar: 'لم يعد هذا العنصر موجودًا.', en: 'This item no longer exists.' },
  not_sent: { ar: 'لم يصل الإعلان إلى أي قناة. راجع ربط القنوات.', en: 'No channel accepted the announcement. Check the channel links.' },
  file_type: { ar: 'هذا النوع من الملفات لا يستطيع الفريق قراءته. أرسل صورة أو PDF أو ملفًا نصيًا.', en: 'The team cannot read this kind of file. Send a picture, a PDF or a text file.' },
  file_size: { ar: 'الملف أكبر من 8 ميجابايت.', en: 'The file is larger than 8 MB.' },
  file_upload: { ar: 'لم يُرفع الملف. تحقق من الاتصال وحاول مجددًا.', en: 'The file was not uploaded. Check the connection and try again.' },
  file_count: { ar: `يمكنك إرسال ${MAX_FILES} ملفات في الرسالة الواحدة.`, en: `You can send ${MAX_FILES} files in one message.` },
  just_checked: { ar: 'انتهى فحص قبل دقائق. انتظر قليلًا قبل فحص جديد.', en: 'An inspection just finished. Wait a few minutes.' },
  not_started: { ar: 'لم يبدأ الفحص. تحقق من رمز GitHub المحفوظ.', en: 'The inspection did not start. Check the saved GitHub token.' },
  runner_lost: { ar: 'توقف جهاز التنفيذ فجأة، فأُعيدت المهمة إلى الانتظار.', en: 'The machine doing the work stopped, so the job is waiting again.' },
  took_too_long: { ar: 'احتاجت المهمة وقتًا أطول من المسموح. قسّمها إلى طلبات أصغر.', en: 'The job took longer than allowed. Split it into smaller requests.' },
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
        <span className="block text-[11px] font-black leading-snug text-white/85 sm:text-[12.5px]">{label}</span>
        <span className="hidden text-[11px] leading-snug text-white/55 sm:block">{hint}</span>
      </span>
    </button>
  );
}

function Patch({ text }) {
  return (
    <pre dir="ltr" className="mt-2 max-h-72 overflow-auto rounded-xl border border-white/10 bg-black/50 p-2.5 text-left font-mono text-[10px] leading-relaxed">
      {text.split('\n').map((line, i) => (
        <span key={i} className={`block min-w-max whitespace-pre ${line.startsWith('+') ? 'bg-emerald-500/10 text-emerald-300' : line.startsWith('-') ? 'bg-red-500/10 text-red-300' : line.startsWith('@@') ? 'text-[rgb(var(--team-ink))]' : 'text-white/55'}`}>{line || ' '}</span>
      ))}
    </pre>
  );
}

// A page address inside an Arabic title keeps its own direction (U+2066 to U+2069).
const isolatePaths = (title) => String(title || '').replace(/\/[\w?=&%./-]*/g, '\u2066$&\u2069');

export function JobCard({ job, undone, lang, busy, onAction }) {
  const [open, setOpen] = useState(false);
  const pick = (entry, fallback = '') => entry?.[lang === 'en' ? 'en' : 'ar'] || fallback;
  const status = STATUS[job.status] || STATUS.queued;
  const button = 'inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-[12px] font-black disabled:opacity-40';
  const flags = (job.flags || []).map((f) => pick(FLAG[f], f.replace(/_/g, ' ')));
  return (
    <article className="rounded-2xl border border-white/[0.09] bg-white/[0.03] p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-[12.5px] font-black leading-snug text-white/90">{isolatePaths(job.title)}</h3>
          <p className="mt-0.5 text-[11.5px] font-bold text-[rgb(var(--team-ink)/0.8)]">{pick(TEAM[job.agent], job.agent)}</p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-black ${status.tone}`}>
          {job.status === 'running' && <Loader2 size={10} className="animate-spin" />}
          {job.status === 'queued' && <Clock3 size={10} />}
          {pick(status)}
        </span>
      </div>
      {job.status === 'running' && <p className="mt-2 text-[12px] text-white/65">{pick(STAGE[job.stage], '…')}</p>}
      {job.status === 'queued' && job.after_job && !job.error && <p className="mt-2 text-[12px] text-white/65">{lang === 'en' ? 'Starts when the change it builds on is finished' : 'يبدأ بعد انتهاء التعديل الذي يعتمد عليه'}</p>}
      {job.skills?.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-white/60"><Sparkles size={12} className="shrink-0" />
          <span>{lang === 'en' ? 'Skills:' : 'المهارات:'}</span><bdi>{job.skills.join(lang === 'en' ? ', ' : '، ')}</bdi>
        </p>
      )}
      {job.summary && !['queued', 'running'].includes(job.status) && <p className="mt-2 whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-white/70">{job.summary}</p>}
      {job.summary && !['queued', 'running'].includes(job.status) && <CopyButton text={`${job.title}\n\n${job.summary}`} className="mt-2 text-white/60" />}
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

const ACTION = {
  set_role: { ar: 'تغيير دور', en: 'Change role', Icon: UserCog },
  suspend_user: { ar: 'إيقاف حساب', en: 'Suspend account', Icon: UserX },
  unsuspend_user: { ar: 'إعادة تفعيل حساب', en: 'Reactivate account', Icon: UserCheck },
  review_request: { ar: 'الرد على طلب صلاحية', en: 'Answer an access request', Icon: UserCheck },
  incident_status: { ar: 'تحديث حالة عطل', en: 'Update an incident', Icon: Bug },
  announce: { ar: 'إعلان في القنوات', en: 'Post an announcement', Icon: Megaphone },
  team_settings: { ar: 'تغيير إعدادات الفريق', en: 'Change team settings', Icon: Settings2 },
};
const ACTION_STATUS = {
  proposed: { ar: 'ينتظر تأكيدك', en: 'Needs your confirmation', tone: STATUS.review.tone },
  running: { ar: 'يُنفَّذ', en: 'Running', tone: STATUS.running.tone },
  done: { ar: 'نُفّذ', en: 'Done', tone: STATUS.published.tone },
  failed: { ar: 'لم يُنفَّذ', en: 'Not done', tone: STATUS.failed.tone },
  dismissed: { ar: 'أُلغي', en: 'Cancelled', tone: STATUS.rejected.tone },
};
const CHANNEL = { telegram: { ar: 'تيليجرام', en: 'Telegram' }, discord: { ar: 'ديسكورد', en: 'Discord' }, whatsapp: { ar: 'واتساب', en: 'WhatsApp' } };
const INCIDENT = { open: { ar: 'مفتوح', en: 'Open' }, acknowledged: { ar: 'قيد المعالجة', en: 'In progress' }, resolved: { ar: 'تم الحل', en: 'Resolved' }, ignored: { ar: 'متجاهل', en: 'Ignored' } };

/** What will happen, built from the stored values and never from the agent's words. */
function actionLines({ type, params = {}, target_label: target }, lang) {
  const en = lang === 'en';
  const onOff = (v) => (v ? (en ? 'on' : 'تشغيل') : (en ? 'off' : 'إيقاف'));
  if (type === 'set_role') return [target, `${en ? 'New role' : 'الدور الجديد'}: ${roleLabel(params.role, lang)}`];
  if (type === 'review_request') return [target, params.approve ? (en ? 'Answer: approve' : 'الرد: قبول') : (en ? 'Answer: reject' : 'الرد: رفض')];
  if (type === 'incident_status') return [target, `${en ? 'New status' : 'الحالة الجديدة'}: ${INCIDENT[params.status]?.[en ? 'en' : 'ar'] || params.status}`];
  if (type === 'announce') return [params.title, ...(params.lines || []), `${en ? 'To' : 'إلى'}: ${(params.channels || []).map((c) => CHANNEL[c]?.[en ? 'en' : 'ar'] || c).join(en ? ', ' : '، ')}`];
  if (type === 'team_settings') {
    return [
      'auto_fix' in params && `${en ? 'Fix new errors by itself' : 'إصلاح الأعطال تلقائيًا'}: ${onOff(params.auto_fix)}`,
      'auto_publish' in params && `${en ? 'Publish without asking' : 'النشر دون انتظار الموافقة'}: ${onOff(params.auto_publish)}`,
      'daily_limit' in params && `${en ? 'Automatic fixes a day' : 'حد الإصلاح التلقائي يوميًا'}: ${params.daily_limit}`,
    ].filter(Boolean);
  }
  return [target];
}

/** An admin action an agent prepared. Nothing happens before the admin confirms. */
export function ActionCard({ item, busy, onDecide }) {
  const { lang } = useLang();
  const k = lang === 'en' ? 'en' : 'ar';
  const kind = ACTION[item.type] || ACTION.team_settings;
  const status = ACTION_STATUS[item.status] || ACTION_STATUS.proposed;
  const [first, ...rest] = actionLines(item, lang).filter(Boolean);
  const button = 'inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[12.5px] font-black disabled:opacity-40';
  return (
    <article className="rounded-2xl border border-white/[0.09] bg-white/[0.03] p-3">
      <div className="flex items-start gap-2">
        <kind.Icon size={16} className="mt-0.5 shrink-0 text-[rgb(var(--team-ink))]" />
        <h3 className="min-w-0 flex-1 text-[13px] font-black leading-snug text-white/90">{kind[k]}</h3>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-black ${status.tone}`}>{status[k]}</span>
      </div>
      <p dir="auto" className="mt-2 break-words text-[13px] font-bold text-white/85">{first}</p>
      {rest.map((line, i) => <p key={i} dir="auto" className="mt-0.5 break-words text-[12px] leading-relaxed text-white/65">{line}</p>)}
      {item.error && <p className="mt-2 flex items-start gap-1.5 text-[12px] text-amber-200/90"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{ERROR[item.error]?.[k] || item.error}</p>}
      {item.status === 'proposed' && (
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={busy} onClick={() => onDecide(item, true)} className={`${button} bg-emerald-700 text-white`}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{lang === 'en' ? 'Confirm' : 'أكّد التنفيذ'}
          </button>
          <button type="button" disabled={busy} onClick={() => onDecide(item, false)} className={`${button} border border-white/10 bg-white/[0.04] text-white/70`}><X size={14} />{lang === 'en' ? 'Cancel' : 'ألغِ'}</button>
        </div>
      )}
    </article>
  );
}

const EMPTY = { messages: [], jobs: [], actions: [], settings: null, conversations: [], check: null };
/** The general conversation has no id of its own. */
const keyOf = (conversation) => conversation || 'general';

/** The team's live state and everything an admin can do with it. */
export function useAgentTeam(enabled = true) {
  const { lang } = useLang();
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [conversation, setConversation] = useState(null);
  const [opening, setOpening] = useState(false);
  // One waiting message per conversation, so several can be answered at once.
  const [sending, setSending] = useState({});
  const [busyIds, setBusyIds] = useState([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const current = useRef(null);
  const say = useCallback((e) => {
    const entry = ERROR[e?.code];
    setError(entry ? entry[lang === 'en' ? 'en' : 'ar'] : (lang === 'en' ? 'Could not reach the team. Try again.' : 'تعذّر الوصول إلى الفريق. حاول مجددًا.'));
  }, [lang]);

  const refresh = useCallback(async () => {
    const asked = current.current;
    const next = await loadTeam(asked);
    // The admin may have opened another conversation while this one was loading.
    if (asked === current.current) setData(next);
    return next;
  }, []);

  const open = useCallback(async (id) => {
    current.current = id;
    setConversation(id);
    setError('');
    setData((prev) => ({ ...prev, messages: [] }));
    if (id === 'new') return;
    setOpening(true);
    try { await refresh(); } catch (e) { say(e); }
    if (current.current === id) setOpening(false);
  }, [refresh, say]);

  useEffect(() => {
    if (enabled) refresh().catch(say).finally(() => setLoading(false));
  }, [enabled, refresh, say]);

  // Quick while work is under way, relaxed otherwise, silent in the background.
  const active = data.jobs.some((j) => ['queued', 'running'].includes(j.status));
  useEffect(() => {
    if (!enabled) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh().catch(() => {});
    }, active ? 5000 : 20000);
    return () => clearInterval(timer);
  }, [enabled, active, refresh]);

  const undone = useMemo(() => new Set(data.jobs.filter((j) => j.source_job && !['failed', 'rejected'].includes(j.status)).map((j) => j.source_job)), [data.jobs]);

  /** Resolves to true once the message is saved. */
  const send = async (value, files = []) => {
    const message = value.trim();
    const from = conversation;
    const key = from === 'new' ? `new-${Date.now()}` : keyOf(from);
    if ((!message && !files.length) || (from !== 'new' && sending[key]) || (from === 'new' && Object.values(sending).some((x) => x.fresh))) return false;
    setError('');
    setSending((all) => ({ ...all, [key]: { text: message, files, fresh: from === 'new' } }));
    try {
      const reply = await callTeam('send', { text: message, conversation_id: from, attachments: files });
      if (from === 'new' && current.current === 'new' && reply.conversation_id) await open(reply.conversation_id);
      else await refresh();
      return true;
    } catch (e) {
      if (current.current === from) say(e);
      // The reply may only have been slow: keep the text unless it was saved.
      const next = await refresh().catch(() => null);
      if (from === 'new') {
        const saved = next?.conversations.find((c) => Date.now() - new Date(c.created_at).getTime() < 240_000 && message.startsWith(c.title.slice(0, 40)));
        if (saved && current.current === 'new') await open(saved.id);
        return !!saved;
      }
      return !!next?.messages.slice(-4).some((m) => m.author === 'admin' && m.text === message);
    } finally { setSending(({ [key]: _done, ...rest }) => rest); }
  };
  const pending = conversation === 'new' ? Object.values(sending).find((x) => x.fresh) : sending[keyOf(conversation)];
  const pendingText = pending ? pending.text || pending.files.map((f) => f.name).join(', ') : '';

  const editConversation = async (id, patch) => {
    try { await callTeam('conversation_update', { id, ...patch }); } catch (e) { say(e); }
    if (patch.archived && current.current === id) await open(null);
    else await refresh().catch(() => {});
  };

  const run = async (id, action, body) => {
    setBusyIds((ids) => [...ids, id]);
    setError('');
    try { await callTeam(action, body); } catch (e) { say(e); }
    await refresh().catch(() => {});
    setBusyIds((ids) => ids.filter((x) => x !== id));
  };
  const act = (action, job) => run(job.id, action, { job_id: job.id });
  const decide = (item, approve) => run(item.id, approve ? 'confirm_action' : 'dismiss_action', { action_id: item.id });

  const saveSetting = async (patch) => {
    setSavingSettings(true);
    setError('');
    try {
      const { settings } = await callTeam('settings', patch);
      setData((prev) => ({ ...prev, settings }));
    } catch (e) { say(e); }
    setSavingSettings(false);
  };

  const checkNow = async () => {
    setError('');
    try { await callTeam('watch_now'); return true; } catch (e) { say(e); return false; }
  };

  return {
    ...data, undone, loading, error, busyIds, savingSettings, refresh, send, act, decide, saveSetting, checkNow, say,
    conversation, opening, open, editConversation, sending, pendingText, pendingFiles: pending?.files || [], reading: Object.keys(sending).length > 0,
  };
}

export function TeamSettings({ team, className = '' }) {
  const { lang } = useLang();
  const { settings, savingSettings, saveSetting } = team;
  if (!settings) return null;
  return (
    <div className={`flex gap-2 ${className}`}>
      <Toggle on={settings.auto_fix} busy={savingSettings} onChange={(v) => saveSetting({ auto_fix: v })}
        label={lang === 'en' ? 'Fix new errors by itself' : 'إصلاح الأعطال تلقائيًا'}
        hint={lang === 'en' ? `As soon as a user hits one, up to ${settings.daily_limit} a day` : `فور ظهورها عند أي مستخدم، حتى ${settings.daily_limit} يوميًا`} />
      <Toggle on={settings.auto_publish} busy={savingSettings} onChange={(v) => saveSetting({ auto_publish: v })}
        label={lang === 'en' ? 'Publish without asking' : 'النشر دون انتظار موافقتي'}
        hint={lang === 'en' ? 'Only after every check passes' : 'فقط بعد اجتياز كل الفحوص'} />
    </div>
  );
}

/** The conversation: messages, with every job and action where it was created. */
export function TeamChat({ team, initialText = '', suggestions = null, autoFocus = false, className = '' }) {
  const { lang, dir } = useLang();
  const { messages, jobs, actions, loading, opening, error, pendingText, pendingFiles, conversation } = team;
  const [text, setText] = useState(initialText);
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(0);
  const endRef = useRef(null);
  const pickRef = useRef(null);
  const inputRef = useRef(null);
  useEffect(() => { setText(initialText); }, [initialText]);
  useEffect(() => { if (autoFocus) inputRef.current?.focus(); }, [autoFocus]);

  const feed = useMemo(() => [
    ...messages.map((m) => ({ type: 'message', at: m.created_at, id: m.id, item: m })),
    ...jobs.filter((j) => (j.conversation_id || null) === conversation).map((j) => ({ type: 'job', at: j.created_at, id: j.id, item: j })),
    ...actions.filter((a) => (a.conversation_id || null) === conversation).map((a) => ({ type: 'action', at: a.created_at, id: a.id, item: a })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at)), [messages, jobs, actions, conversation]);

  const lastId = feed[feed.length - 1]?.id;
  // Scroll the conversation only, never the page around it.
  useEffect(() => {
    const box = endRef.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lastId, feed.length, pendingText]);

  const submit = async (value = text) => {
    if ((!value.trim() && !files.length) || pendingText || uploading) return;
    const sent = files;
    setText('');
    setFiles([]);
    if (!(await team.send(value, sent))) {
      setText((typed) => (typed.trim() ? `${value}\n${typed}` : value));
      setFiles((chosen) => [...sent, ...chosen].slice(0, MAX_FILES));
    }
  };

  const attach = async (list) => {
    const chosen = [...list];
    if (!chosen.length) return;
    const room = MAX_FILES - files.length - uploading;
    if (chosen.length > room) team.say({ code: 'file_count' });
    await Promise.all(chosen.slice(0, Math.max(0, room)).map(async (file) => {
      setUploading((n) => n + 1);
      try { const done = await uploadFile(file); setFiles((all) => [...all, done]); } catch (e) { team.say({ code: `file_${e.message}` }); }
      setUploading((n) => n - 1);
    }));
  };

  return (
    <div className={`relative flex min-h-0 flex-col ${className}`} dir={dir}
      onDragOver={(e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); }}
      onDrop={(e) => { if (e.dataTransfer?.files?.length) { e.preventDefault(); attach(e.dataTransfer.files); } }}>
      <ConversationBar team={team} onOpened={() => inputRef.current?.focus()} />
      {/* Pictures arrive after the text: stay at the end unless the admin scrolled up. */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4"
        onLoadCapture={(e) => { const box = e.currentTarget; if (box.scrollHeight - box.scrollTop - box.clientHeight < 480) box.scrollTop = box.scrollHeight; }}>
        {(loading || opening) && <div className="flex justify-center py-10"><Loader2 size={22} className="animate-spin text-[rgb(var(--team-ink))]" /></div>}
        {!loading && !opening && feed.length === 0 && !pendingText && (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Bot size={30} className="text-[rgb(var(--team-ink)/0.6)]" />
            <p className="text-sm font-black text-white/85">{lang === 'en' ? 'Tell the team what to fix or change' : 'اطلب من الفريق أي إصلاح أو تعديل'}</p>
            <p className="max-w-sm text-[11.5px] leading-relaxed text-white/50">
              {lang === 'en' ? 'They change and publish the site’s files, and prepare account, incident and announcement actions for you to confirm.' : 'يعدّلون ملفات الموقع وينشرونها، ويجهّزون لك إجراءات الحسابات والأعطال والإعلانات لتؤكدها.'}
            </p>
          </div>
        )}
        {feed.map(({ type, id, item }) => (type === 'action'
          ? <ActionCard key={id} item={item} busy={team.busyIds.includes(id)} onDecide={team.decide} />
          : type === 'job'
          ? <JobCard key={id} job={item} undone={team.undone.has(id)} lang={lang} busy={team.busyIds.includes(id)} onAction={team.act} />
          : (
            <div key={id} className={`flex ${item.author === 'admin' ? 'justify-start' : 'justify-end'}`}>
              <div className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 ${item.author === 'admin' ? 'bg-[rgb(var(--team))] text-primary-foreground' : 'border border-white/[0.08] bg-white/[0.05] text-white/85'}`}>
                <div className="mb-1 flex items-center justify-between gap-5">
                  <p className={`min-w-0 truncate text-[11px] font-black ${item.author === 'admin' ? 'opacity-75' : 'text-[rgb(var(--team-ink))]'}`}>
                    {item.author === 'admin' ? item.user_name : TEAM[item.agent]?.[lang === 'en' ? 'en' : 'ar']}
                  </p>
                  {item.text && <CopyButton text={item.text} className={item.author === 'admin' ? 'opacity-80' : 'text-white/60'} />}
                </div>
                <p dir="auto" className="whitespace-pre-wrap break-words text-[12.5px] leading-relaxed">{item.text}</p>
                <FileList files={item.attachments} />
              </div>
            </div>
          )))}
        {pendingText && (
          <>
            <div className="flex justify-start"><p dir="auto" className="max-w-[86%] whitespace-pre-wrap break-words rounded-2xl bg-[rgb(var(--team)/0.8)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-primary-foreground">{pendingText}</p></div>
            {pendingFiles.length > 0 && <div className="flex justify-start"><FileList files={pendingFiles} /></div>}
            <p className="flex items-center justify-end gap-1.5 text-[11px] text-white/50"><Loader2 size={12} className="animate-spin" />{lang === 'en' ? 'The team lead is reading…' : 'قائد الفريق يقرأ طلبك…'}</p>
          </>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-white/[0.08] px-4 pt-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {error && <p role="alert" className="mb-2 text-[11.5px] font-bold text-rose-300">{error}</p>}
        {!text && !files.length && feed.length < 3 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {(suggestions || SUGGESTIONS[lang === 'en' ? 'en' : 'ar']).map((s) => (
              <button key={s} type="button" disabled={!!pendingText} onClick={() => submit(s)} className="rounded-full border border-[rgb(var(--team)/0.25)] bg-[rgb(var(--team)/0.1)] px-3 py-1.5 text-[11px] font-bold text-[rgb(var(--team-ink))] disabled:opacity-40">{s}</button>
            ))}
          </div>
        )}
        {(files.length > 0 || uploading > 0) && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <FileList files={files} onRemove={(path) => setFiles((all) => all.filter((f) => f.path !== path))} />
            {uploading > 0 && <span className="flex items-center gap-1.5 text-[12px] text-white/65"><Loader2 size={13} className="animate-spin" />{lang === 'en' ? 'Uploading…' : 'جارٍ الرفع…'}</span>}
          </div>
        )}
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input ref={pickRef} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { attach(e.target.files); e.target.value = ''; }} />
          <button type="button" onClick={() => pickRef.current?.click()} aria-label={lang === 'en' ? 'Attach files' : 'إرفاق ملفات'}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/75"><Paperclip size={17} /></button>
          <textarea ref={inputRef} onPaste={(e) => { if (e.clipboardData?.files?.length) { e.preventDefault(); attach(e.clipboardData.files); } }} value={text} onChange={(e) => setText(e.target.value)} rows={text.length > 60 || text.includes('\n') ? 4 : 1} maxLength={4000} dir="auto"
            onKeyDown={enterToSend(() => submit())} enterKeyHint="send"
            aria-label={lang === 'en' ? 'Message the team' : 'رسالة إلى الفريق'}
            placeholder={lang === 'en' ? 'What should change?' : 'ما الذي تريد إصلاحه أو تغييره؟'}
            className="min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-white/10 bg-black/30 px-3.5 py-3 text-base leading-snug text-white outline-none placeholder:text-white/50 focus:border-[rgb(var(--team)/0.6)] sm:text-[13px]" />
          <button type="submit" disabled={(!text.trim() && !files.length) || !!pendingText || uploading > 0} aria-label={lang === 'en' ? 'Send' : 'إرسال'}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--team))] text-primary-foreground disabled:opacity-35">
            {pendingText ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} className="rtl:-scale-x-100" />}
          </button>
        </form>
      </div>
    </div>
  );
}

/** The team's room inside the repair center. */
export default function AgentTeam({ initialText = '', className = '' }) {
  const team = useAgentTeam();
  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <TeamSettings team={team} className="border-b border-white/[0.07] px-4 py-2.5" />
      <TeamChat team={team} initialText={initialText} className="flex-1" />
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
