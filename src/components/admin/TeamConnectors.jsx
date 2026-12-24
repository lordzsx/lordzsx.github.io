import { useState } from 'react';
import { KeyRound, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { callTeam } from '@/lib/siteAgents';
import { loadConnectors } from '@/lib/teamWorkspace';
import { Failed, Loading, counted, field, plate, quiet, strong, useLoad, useText } from './ui';
import { Switch } from './TeamSkills';

const ERROR = {
  bad_address: ['العنوان يجب أن يكون رابط https عامًا لخادم MCP.', 'The address must be a public https link to an MCP server.'],
  bad_name: ['اكتب اسمًا بالحروف الإنجليزية.', 'Write a name in English letters.'],
  name_taken: ['يوجد موصل بهذا الاسم.', 'A connector with this name exists.'],
  too_many: ['وصلت إلى 12 موصلًا.', 'There are 12 connectors already.'],
  bad_key: ['هذا المفتاح غير صالح. انسخه كاملًا دون مسافات.', 'This key is not valid. Copy all of it without spaces.'],
};
const PROBLEM = {
  needs_sign_in: ['الخدمة تطلب مفتاح دخول', 'The service asks for an access key'],
  timeout: ['الخدمة لا تستجيب', 'The service does not answer'],
};
const label = 'block space-y-1.5 text-[12.5px] font-bold text-white/80';

function Form({ start, onDone, say }) {
  const L = useText();
  const [draft, setDraft] = useState({ name: '', url: '', token: '', read_only: true, ...start });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await callTeam('connector_save', { id: start.id, connector: { ...draft, enabled: start.enabled !== false } }); onDone(true); } catch (err) { say(err); setBusy(false); }
  };
  return (
    <form onSubmit={save} className={`${plate} space-y-3.5 p-3.5`}>
      <label className={label}><span>{L('الاسم بالإنجليزية', 'Name')}</span><input required maxLength={40} dir="ltr" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={`${field} w-full`} /></label>
      <label className={label}><span>{L('رابط خادم MCP', 'MCP server address')}</span><input required type="url" dir="ltr" placeholder="https://…/mcp" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} className={`${field} w-full`} /></label>
      <label className={label}><span>{start.has_token ? L('مفتاح جديد (اتركه فارغًا للإبقاء على المحفوظ)', 'New key (leave empty to keep the saved one)') : L('مفتاح الدخول، إن طلبته الخدمة', 'Access key, if the service needs one')}</span><input type="password" autoComplete="off" dir="ltr" value={draft.token} onChange={(e) => setDraft({ ...draft, token: e.target.value })} className={`${field} w-full`} /></label>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-white/75">{L('للقراءة فقط: يبحث الفريق في الخدمة ولا يغيّر فيها شيئًا', 'Read only: the team may look things up but change nothing there')}</p>
        <Switch on={draft.read_only} label={L('للقراءة فقط', 'Read only')} onChange={(v) => setDraft({ ...draft, read_only: v })} />
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={strong}>{busy && <Loader2 size={14} className="animate-spin" />}{L('احفظ واختبر الاتصال', 'Save and test')}</button>
        <button type="button" onClick={() => onDone(false)} className={quiet}>{L('إلغاء', 'Cancel')}</button>
      </div>
    </form>
  );
}

/** A service the team uses with a key. Saved keys stay on the server and are never shown. */
function KeyBox({ keys, title, on, off, help, say }) {
  const L = useText();
  const { data, reload } = useLoad(() => callTeam('keys').then((r) => r.saved));
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const ready = keys.every(([k]) => data?.includes(k));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      for (const [name] of keys) if (values[name]?.trim()) await callTeam('key_save', { name, value: values[name].trim() });
      setValues({}); setOpen(false); reload();
    } catch (err) { say(err); }
    setBusy(false);
  };
  return (
    <section className={`${plate} space-y-3 p-3.5`}>
      <div className="flex items-center gap-3">
        <KeyRound size={16} className="shrink-0 text-white/60" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[13.5px] font-black text-white/90">{title}</h3>
          <p className="text-[12px] leading-relaxed text-white/65">{data ? (ready ? on : off) : ''}</p>
        </div>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={quiet}>{ready ? L('غيّر', 'Change') : L('أضف', 'Add')}</button>
      </div>
      {open && (
        <form onSubmit={save} className="space-y-3">
          <p className="text-[12px] leading-relaxed text-white/65">{help}</p>
          {keys.map(([k, name]) => <label key={k} className={label}><span dir="ltr">{name}</span><input type="password" autoComplete="off" dir="ltr" value={values[k] || ''} onChange={(e) => setValues({ ...values, [k]: e.target.value })} className={`${field} w-full`} /></label>)}
          <button type="submit" disabled={busy} className={strong}>{busy && <Loader2 size={14} className="animate-spin" />}{L('احفظ', 'Save')}</button>
        </form>
      )}
    </section>
  );
}

export default function TeamConnectors() {
  const { lang } = useLang();
  const L = useText();
  const i = lang === 'en' ? 1 : 0;
  const { data, failed, reload } = useLoad(loadConnectors);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const say = (e) => setError((ERROR[e?.code] || ['لم يكتمل الإجراء. حاول مجددًا.', 'That did not work. Try again.'])[i]);
  const act = async (id, action, body) => {
    setBusy(id); setError('');
    try { await callTeam(action, { id, ...body }); reload(); } catch (e) { say(e); }
    setBusy('');
  };
  if (!data) return failed ? <Failed onRetry={reload} /> : <Loading />;
  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-relaxed text-white/70">{L('الموصل يربط الفريق بخدمة خارجية تدعم MCP، مثل خدمة توثيق أو بحث. يستخدمه قائد الفريق في المحادثة عندما يحتاج إليه طلبك.', 'A connector links the team to an outside service that speaks MCP, such as documentation or search. The team lead uses it in the chat when your request needs it.')}</p>
      {form ? <Form key={form.id || 'new'} start={form} say={say} onDone={(saved) => { setForm(null); setError(''); if (saved) reload(); }} />
        : <button type="button" onClick={() => setForm({})} className={strong}><Plus size={15} />{L('أضف موصلًا', 'Add a connector')}</button>}
      {error && <p role="alert" className="text-[12.5px] font-bold text-rose-300">{error}</p>}
      <ul className={`${plate} divide-y divide-white/[0.06] empty:hidden`}>
        {data.map((c) => {
          const usable = (c.tools || []).filter((t) => !c.read_only || t.read).length;
          return (
            <li key={c.id} className="flex items-center gap-1 pe-1.5 ps-3.5">
              <button type="button" onClick={() => { setError(''); setForm(c); }} className="min-h-16 min-w-0 flex-1 py-2.5 text-start">
                <span className="block truncate text-[13.5px] font-black text-white/90"><bdi>{c.name}</bdi></span>
                <span className={`block text-[12px] ${c.error || !usable ? 'text-amber-300' : 'text-white/60'}`}>
                  {c.error ? PROBLEM[c.error]?.[i] || `${L('لا يعمل', 'Not working')}: ${c.error}`
                    : usable ? counted(usable, lang, ['أداة واحدة جاهزة', 'أداتان جاهزتان', 'أدوات جاهزة', 'أداة جاهزة'], ['tool ready', 'tools ready'])
                      : L('لا أدوات للقراءة فقط في هذه الخدمة', 'No read-only tools in this service')}
                </span>
              </button>
              <button type="button" disabled={busy === c.id} onClick={() => act(c.id, 'connector_test')} aria-label={`${L('اختبر', 'Test')} ${c.name}`} className="grid h-11 w-11 place-items-center rounded-xl text-white/60 hover:bg-white/[0.07]"><RefreshCw size={15} className={busy === c.id ? 'animate-spin' : ''} /></button>
              <button type="button" disabled={busy === c.id} onClick={() => act(c.id, 'connector_delete')} aria-label={`${L('حذف', 'Delete')} ${c.name}`} className="grid h-11 w-11 place-items-center rounded-xl text-white/60 hover:bg-white/[0.07]"><Trash2 size={15} /></button>
            </li>
          );
        })}
      </ul>
      <KeyBox say={say} title={L('مفتاح الذكاء الاصطناعي للفرق', 'AI key of the teams')} keys={[['agents_gemini_api_key', 'Gemini API key']]}
        on={L('تعمل الفرق بمفتاح خاص بها، وله حصة منفصلة عن Nova والمترجمين.', 'The teams run on their own key, with a quota separate from Nova and the translators.')}
        off={L('تعمل الفرق بالمفتاح العام للموقع.', "The teams run on the site's shared key.")}
        help={L('أنشئ مفتاحًا في Google AI Studio وألصقه هنا. يُختبر قبل حفظه، ولا يظهر هنا ثانية.', 'Create a key in Google AI Studio and paste it here. It is tested before it is saved and never shown again.')} />
      <KeyBox say={say} title={L('خدمة رسم الصور', 'Picture service')} keys={[['cloudflare_account_id', 'Account ID'], ['cloudflare_ai_token', 'API Token']]}
        on={L('تعمل على حسابك المجاني في Cloudflare.', 'Runs on your free Cloudflare account.')}
        off={L('تعمل على Pollinations المجانية دون حساب. أضف مفتاح Cloudflare المجاني لتصبح أثبت.', 'Runs on the free Pollinations service, no account. Add a free Cloudflare key to make it steadier.')}
        help={L('من لوحة Cloudflare افتح Workers AI ثم Use REST API، وانسخ القيمتين. تُحفظان في الخادم ولا تظهران هنا ثانية.', 'In the Cloudflare dashboard open Workers AI, then Use REST API, and copy both values. They are kept on the server and never shown again.')} />
    </div>
  );
}
