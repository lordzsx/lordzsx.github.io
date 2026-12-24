import { useRef, useState } from 'react';
import { Download, FileUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { callTeam } from '@/lib/siteAgents';
import { loadSkills } from '@/lib/teamWorkspace';
import { UNIT } from './TeamFormation';
import { Empty, Failed, Loading, field, plate, quiet, strong, useLoad, useText } from './ui';

const ERROR = {
  bad_skill: ['ينقص المهارة اسم أو وصف أو تعليمات (20 حرفًا على الأقل، و24 ألف حرف على الأكثر).', 'The skill needs a name, a description and instructions (20 to 24,000 characters).'],
  name_taken: ['توجد مهارة بهذا الاسم.', 'A skill with this name exists.'],
  bad_link: ['ضع رابطًا من github.com لملف SKILL.md أو لمستودع عام.', 'Use a github.com link to a SKILL.md file or a public repository.'],
  not_found: ['لم نجد شيئًا في هذا الرابط.', 'Nothing was found at this link.'],
  no_skills: ['لا توجد ملفات SKILL.md في هذا المستودع.', 'This repository has no SKILL.md files.'],
  github_busy: ['خدمة GitHub لا تستجيب الآن. حاول بعد قليل.', 'GitHub is not answering. Try again soon.'],
  too_many: ['وصلت إلى 80 مهارة. احذف ما لا تحتاجه أولًا.', 'There are 80 skills already. Delete some first.'],
};
const ORIGIN = { builtin: ['أساسية', 'Built in'], admin: ['أضافها مسؤول', 'Added by an admin'], team: ['كتبها الفريق', 'Written by the team'], imported: ['محمّلة', 'Downloaded'] };
const TEAMS = { ...UNIT, lead: { ar: 'قائد الفريق', en: 'Team lead' } };
const area = `${field} h-auto w-full resize-y py-2.5 leading-relaxed`;

/** Name and description from the top of a SKILL.md file; the rest is the text. */
function readSkillFile(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
  const value = (key) => (new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(m?.[1] || '')?.[1] || '').replace(/^["']|["']$/g, '');
  return { title: value('name'), name: value('name'), description: value('description').slice(0, 400), content: (m ? m[2] : text).trim(), triggers: [] };
}

function Editor({ skill, onDone, say }) {
  const L = useText();
  const [draft, setDraft] = useState({ title: '', description: '', content: '', ...skill, triggers: (skill.triggers || []).join('، ') });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const name = skill.name || (/[a-z]/i.test(draft.title) ? draft.title : `skill-${Date.now().toString(36)}`);
      await callTeam('skill_save', { id: skill.id, skill: { ...draft, name, triggers: draft.triggers.split(/[,،\n]/).map((t) => t.trim()).filter(Boolean), enabled: skill.id ? skill.enabled : true } });
      onDone(true);
    } catch (err) { say(err); setBusy(false); }
  };
  const label = 'block space-y-1.5 text-[12.5px] font-bold text-white/80';
  return (
    <form onSubmit={save} className={`${plate} space-y-3.5 p-3.5`}>
      <label className={label}><span>{L('اسم المهارة', 'Skill name')}</span><input required maxLength={80} dir="auto" value={draft.title} onChange={set('title')} className={`${field} w-full`} /></label>
      <label className={label}><span>{L('متى يستخدمها الفريق؟', 'When should the team use it?')}</span><input required maxLength={400} dir="auto" value={draft.description} onChange={set('description')} className={`${field} w-full`} /></label>
      <label className={label}><span>{L('من يعمل بها؟', 'Who works with it?')}</span>
        <select value={draft.agents?.[0] || ''} onChange={(e) => setDraft((d) => ({ ...d, agents: e.target.value ? [e.target.value] : [] }))} className={`${field} w-full`}>
          <option value="">{L('أي فريق يحتاجها', 'Any team that needs it')}</option>
          {Object.entries(TEAMS).map(([id, name]) => <option key={id} value={id}>{id === 'lead' ? L('قائد الفريق', 'The team lead') : L(`فريق ${name.ar} دائمًا`, `Always the ${name.en} team`)}</option>)}
        </select>
      </label>
      <label className={label}><span>{L('كلمات في الطلب تستدعيها، بينها فاصلة', 'Words in a request that call it, separated by commas')}</span><input dir="auto" value={draft.triggers} onChange={set('triggers')} className={`${field} w-full`} /></label>
      <label className={label}><span>{L('التعليمات', 'Instructions')}</span><textarea required minLength={20} maxLength={24000} rows={10} dir="auto" value={draft.content} onChange={set('content')} className={area} /></label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={strong}>{busy && <Loader2 size={14} className="animate-spin" />}{L('احفظ المهارة', 'Save the skill')}</button>
        <button type="button" onClick={() => onDone(false)} className={quiet}>{L('إلغاء', 'Cancel')}</button>
      </div>
    </form>
  );
}

function Importer({ onDone, say }) {
  const L = useText();
  const [url, setUrl] = useState('');
  const [choices, setChoices] = useState(null);
  const [busy, setBusy] = useState('');
  const [added, setAdded] = useState([]);
  const load = async (link) => {
    setBusy(link);
    try {
      const r = await callTeam('skill_import', { url: link });
      if (r.choices) setChoices(r.choices);
      else { setAdded((a) => [...a, link]); onDone(true, !choices); }
    } catch (e) { say(e); }
    setBusy('');
  };
  return (
    <div className={`${plate} space-y-3 p-3.5`}>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (url.trim()) load(url.trim()); }}>
        <input type="url" required dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/anthropics/skills" aria-label={L('رابط GitHub', 'GitHub link')} className={`${field} min-w-[220px] flex-1`} />
        <button type="submit" disabled={!!busy} className={strong}>{busy === url.trim() ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}{L('اعرض المهارات', 'Find skills')}</button>
        <button type="button" onClick={() => onDone(false, true)} className={quiet}>{L('إغلاق', 'Close')}</button>
      </form>
      <p className="text-[12px] leading-relaxed text-white/60">{L('المهارة المحمّلة تصل متوقفة. اقرأ تعليماتها ثم شغّلها، لأن الفريق سيعمل بها. راجع أيضًا ترخيص المستودع.', 'A downloaded skill arrives switched off. Read it before you turn it on, because the team will follow it. Check the repository’s licence too.')}</p>
      {choices && (
        <ul className="max-h-80 divide-y divide-white/[0.06] overflow-y-auto">
          {choices.map((c) => (
            <li key={c.url} className="flex min-h-12 items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[13px] text-white/85"><bdi>{c.name}</bdi></span>
              <button type="button" disabled={!!busy || added.includes(c.url)} onClick={() => load(c.url)} className={quiet}>{busy === c.url && <Loader2 size={13} className="animate-spin" />}{added.includes(c.url) ? L('حُمّلت', 'Downloaded') : L('حمّل', 'Download')}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Switch({ on, busy, label, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={busy} onClick={() => onChange(!on)} className="grid h-11 w-14 shrink-0 place-items-center disabled:opacity-50">
      <span dir="ltr" className={`relative h-6 w-11 rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-white/20'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-[left] ${on ? 'left-[22px]' : 'left-0.5'}`} /></span>
    </button>
  );
}

export default function TeamSkills() {
  const { lang } = useLang();
  const L = useText();
  const { data, failed, reload } = useLoad(loadSkills);
  const [mode, setMode] = useState(null); // 'import', or the skill being written
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const fileRef = useRef(null);
  const say = (e) => setError((ERROR[e?.code] || ['لم يكتمل الإجراء. حاول مجددًا.', 'That did not work. Try again.'])[lang === 'en' ? 1 : 0]);
  const act = async (id, action, body) => {
    setBusy(id); setError('');
    try { await callTeam(action, { id, ...body }); reload(); } catch (e) { say(e); }
    setBusy('');
  };
  const done = (saved, close = true) => { setError(''); if (close) setMode(null); if (saved) reload(); };
  if (!data) return failed ? <Failed onRetry={reload} /> : <Loading />;
  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-relaxed text-white/70">{L('لكل فريق مهارات يعمل بها دائمًا، ويضيف إليها ما يناسب معنى طلبك. لا تحتاج إلى ذكر اسم أي مهارة. تظهر المهارات المستخدمة على بطاقة المهمة.', 'Each team always works with its own skills and adds the ones that fit what you mean. You never need to name a skill. The job card shows which ones were used.')}</p>
      {mode === 'import' ? <Importer onDone={done} say={say} /> : mode ? <Editor key={mode.id || 'new'} skill={mode} onDone={done} say={say} /> : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode({})} className={strong}><Plus size={15} />{L('اكتب مهارة', 'Write a skill')}</button>
          <button type="button" onClick={() => setMode('import')} className={quiet}><Download size={14} />{L('حمّل من GitHub', 'Download from GitHub')}</button>
          <button type="button" onClick={() => fileRef.current?.click()} className={quiet}><FileUp size={14} />{L('من ملف', 'From a file')}</button>
          <input ref={fileRef} type="file" accept=".md,.txt" hidden onChange={async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) setMode(readSkillFile((await f.text()).slice(0, 24000))); }} />
        </div>
      )}
      {error && <p role="alert" className="text-[12.5px] font-bold text-rose-300">{error}</p>}
      {!data.length && <Empty>{L('لا توجد مهارات بعد.', 'No skills yet.')}</Empty>}
      <ul className={`${plate} divide-y divide-white/[0.06] empty:hidden`}>
        {data.map((s) => (
          <li key={s.id} className="flex items-center gap-1 pe-1.5 ps-3.5">
            <button type="button" onClick={() => { setError(''); setMode(s); window.scrollTo({ top: 0 }); }} className="min-h-16 min-w-0 flex-1 py-2.5 text-start">
              <span className="block truncate text-[13.5px] font-black text-white/90"><bdi>{s.title}</bdi></span>
              <span className="block text-[12px] text-white/60">{s.agents?.length ? s.agents.map((a) => TEAMS[a]?.[lang === 'en' ? 'en' : 'ar']).filter(Boolean).join(L('، ', ', ')) : L('كل الفرق', 'All teams')}{s.origin !== 'builtin' && ` · ${ORIGIN[s.origin]?.[lang === 'en' ? 1 : 0]}`}{!s.enabled && L('، متوقفة', ', off')}</span>
            </button>
            {s.origin !== 'builtin' && <button type="button" disabled={busy === s.id} onClick={() => act(s.id, 'skill_delete')} aria-label={`${L('حذف', 'Delete')} ${s.title}`} className="grid h-11 w-11 place-items-center rounded-xl text-white/55 hover:bg-white/[0.07]"><Trash2 size={15} /></button>}
            <Switch on={s.enabled} busy={busy === s.id} label={s.title} onChange={(v) => act(s.id, 'skill_toggle', { enabled: v })} />
          </li>
        ))}
      </ul>
    </div>
  );
}
