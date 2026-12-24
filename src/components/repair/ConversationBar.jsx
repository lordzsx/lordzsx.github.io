import { useEffect, useRef, useState } from 'react';
import { Archive, Check, ChevronDown, Loader2, MessagesSquare, Pencil, Plus } from 'lucide-react';
import { useLang } from '@/lib/i18n';

const icon = 'grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white/65 hover:bg-white/[0.07]';

/** What happens in a conversation right now, in one short line. */
function stateOf(id, team, en) {
  const jobs = team.jobs.filter((j) => (j.conversation_id || null) === id);
  const waiting = jobs.filter((j) => j.status === 'review').length + team.actions.filter((a) => (a.conversation_id || null) === id && a.status === 'proposed').length;
  const running = jobs.filter((j) => j.status === 'running').length;
  const queued = jobs.filter((j) => j.status === 'queued').length;
  if (team.sending[id || 'general']) return { busy: true, text: en ? 'The team lead is reading' : 'قائد الفريق يقرأ' };
  if (waiting) return { waiting: true, text: en ? 'Needs your decision' : 'تنتظر قرارك' };
  if (running) return { busy: true, text: en ? 'Being worked on' : 'يجري العمل عليها' };
  if (queued) return { text: en ? 'Waiting its turn' : 'في الانتظار' };
  return { text: '' };
}

function Row({ item, team, onPick }) {
  const { lang } = useLang();
  const en = lang === 'en';
  const [name, setName] = useState(null);
  const state = stateOf(item.id, team, en);
  const open = (team.conversation || null) === item.id;
  const save = (e) => {
    e.preventDefault();
    if (name.trim() && name.trim() !== item.title) team.editConversation(item.id, { title: name.trim() });
    setName(null);
  };
  if (name !== null) {
    return (
      <form onSubmit={save} className="flex items-center gap-1 px-2 py-1.5">
        <input autoFocus value={name} maxLength={80} dir="auto" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setName(null); } }}
          aria-label={en ? 'Conversation name' : 'اسم المحادثة'} className="h-11 min-w-0 flex-1 rounded-xl border border-white/20 bg-black/40 px-3 text-base text-white outline-none focus:border-white/50 sm:text-[13px]" />
        <button type="submit" className={icon} aria-label={en ? 'Save the name' : 'حفظ الاسم'}><Check size={17} /></button>
      </form>
    );
  }
  return (
    <div className={`flex items-center rounded-xl ${open ? 'bg-white/[0.09]' : 'hover:bg-white/[0.04]'}`}>
      <button type="button" aria-current={open || undefined} onClick={() => onPick(item.id)} className="flex min-h-[52px] min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 text-start">
        <span className="block w-full truncate text-[13px] font-bold text-white/90"><bdi>{item.title}</bdi></span>
        {state.text && <span className={`flex items-center gap-1.5 text-[11.5px] ${state.waiting ? 'text-amber-300' : 'text-white/60'}`}>{state.busy && <Loader2 size={11} className="animate-spin" />}{state.text}</span>}
      </button>
      {item.id && (
        <>
          <button type="button" className={icon} onClick={() => setName(item.title)} aria-label={`${en ? 'Rename' : 'تغيير اسم'} ${item.title}`}><Pencil size={14} /></button>
          <button type="button" className={icon} onClick={() => team.editConversation(item.id, { archived: true })} aria-label={`${en ? 'Archive' : 'أرشفة'} ${item.title}`}><Archive size={15} /></button>
        </>
      )}
    </div>
  );
}

/** Switches between conversations. Each has its own history, and the teams of all of them work at the same time. */
export default function ConversationBar({ team, onOpened }) {
  const { lang } = useLang();
  const en = lang === 'en';
  const [list, setList] = useState(false);
  const toggle = useRef(null);
  const general = { id: null, title: en ? 'General conversation' : 'المحادثة العامة' };
  const items = [general, ...team.conversations];
  const title = team.conversation === 'new' ? (en ? 'New conversation' : 'محادثة جديدة') : items.find((c) => c.id === team.conversation)?.title || general.title;
  const elsewhere = items.filter((c) => c.id !== team.conversation && stateOf(c.id, team, en).waiting).length;

  useEffect(() => {
    if (!list) return undefined;
    // Before the page's own Escape handler, which would close the whole chat.
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setList(false); toggle.current?.focus(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [list]);

  const pick = (id) => { setList(false); if (id !== team.conversation) team.open(id); };
  return (
    <>
      <div className="flex items-center gap-1 border-b border-white/[0.08] px-2 py-1">
        <button ref={toggle} type="button" aria-expanded={list} onClick={() => setList((v) => !v)} className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-start hover:bg-white/[0.05]">
          <MessagesSquare size={16} className="shrink-0 text-[rgb(var(--team-ink))]" />
          <bdi className="min-w-0 truncate text-[13px] font-black text-white/90">{title}</bdi>
          {elsewhere > 0 && !list && <span aria-label={en ? `${elsewhere} other conversations need you` : `${elsewhere} محادثات أخرى تنتظرك`} className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-amber-400 px-1 text-[11px] font-black text-black">{elsewhere}</span>}
          <ChevronDown size={15} className={`shrink-0 text-white/55 transition-transform ${list ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" disabled={team.conversation === 'new'} onClick={() => { pick('new'); onOpened?.(); }} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-black text-white/85 hover:bg-white/[0.07] disabled:opacity-40">
          <Plus size={16} />{en ? 'New' : 'محادثة جديدة'}
        </button>
      </div>
      {list && (
        <div className="absolute inset-x-0 bottom-0 top-[53px] z-10 overflow-y-auto overscroll-contain bg-[#0d0b0d] p-2">
          <div className="space-y-0.5">{items.map((c) => <Row key={c.id || 'general'} item={c} team={team} onPick={pick} />)}</div>
          <p className="px-3 py-3 text-[12px] leading-relaxed text-white/60">{en ? 'Open a new conversation for every separate request. The teams work on all of them at the same time.' : 'افتح محادثة جديدة لكل طلب منفصل، وتعمل الفرق عليها كلها في الوقت نفسه.'}</p>
        </div>
      )}
    </>
  );
}
