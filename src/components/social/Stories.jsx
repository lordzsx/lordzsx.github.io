import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Eye, Flag, Plus, Send, Trash2, X } from 'lucide-react';
import { at } from '@/lib/social/base';
import * as api from '@/lib/social/api';
import { announce, useLive } from '@/lib/social/live';
import { useMine } from '@/lib/social/me';
import { enterToSend } from '@/lib/enterToSend';
import { formatRelativeTime } from '@/lib/relativeTime';
import { loadChats } from './Chats';
import { Composer } from './Posts';
import { Avatar, Busy, Empty, PersonRow, ReportSheet, Sheet, say, useFile, useText, useTry } from './ui';

let kept = [];
export const forgetStories = () => { kept = []; };

/** Stories of the last day: mine first, then unseen ones. */
export default function Stories() {
  const L = useText();
  const me = useMine();
  const [rows, setRows] = useState(kept);
  const [open, setOpen] = useState(null);
  const [writing, setWriting] = useState(false);
  const load = useCallback(() => { api.feed({ kind: 'story', scope: 'home', limit: 30 }).then((r) => { kept = r; setRows(r); }, () => {}); }, []);
  useEffect(load, [load]);
  useLive('resync', load); useLive('posted', load); useLive('story', load);
  const people = useMemo(() => {
    const by = new Map();
    [...rows].reverse().forEach((s) => { if (!by.has(s.author_id)) by.set(s.author_id, { person: s.author, items: [] }); by.get(s.author_id).items.push(s); });
    return [...by.values()].map((g) => ({ ...g, seen: g.items.every((s) => s.seen) }));
  }, [rows]);
  const mine = people.find((g) => g.person.user_id === me.user_id);
  const others = people.filter((g) => g !== mine).sort((a, b) => a.seen - b.seen);
  const order = mine ? [mine, ...others] : others;
  const ring = (g) => (g.seen ? 'ring-white/25' : 'ring-primary');
  const item = 'flex w-[72px] shrink-0 flex-col items-center gap-1.5 text-center text-[12px] font-bold';
  return (
    <section aria-label={L('القصص', 'Stories')} className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-1" style={{ scrollbarWidth: 'none' }}>
      <span className={`${item} relative`}>
        <button type="button" onClick={() => (mine ? setOpen(mine.person.user_id) : setWriting(true))} aria-label={mine ? L('قصتي', 'My story') : L('أضف قصة', 'Add a story')} className={`rounded-full p-[3px] ${mine ? 'ring-2 ring-white/40' : ''}`}><Avatar person={me} size={56} /></button>
        <button type="button" onClick={() => setWriting(true)} aria-label={L('أضف قصة', 'Add a story')} className="absolute end-0 top-9 grid h-8 w-8 place-items-center"><span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground ring-[3px] ring-background"><Plus size={14} strokeWidth={3.5} /></span></button>
        <span className="w-full truncate">{L('قصتي', 'My story')}</span>
      </span>
      {others.map((g) => (
        <button key={g.person.user_id} type="button" onClick={() => setOpen(g.person.user_id)} className={item}>
          <span className={`rounded-full p-[3px] ring-2 ${ring(g)}`}><Avatar person={g.person} size={56} /></span>
          <span dir="auto" className="w-full truncate">{g.person.display_name}</span>
        </button>
      ))}
      <Composer open={writing} start="story" onClose={() => setWriting(false)} onPosted={(row) => announce('posted', row)} />
      {open && <Player people={order} first={open} onClose={() => { setOpen(null); load(); }} />}
    </section>
  );
}

const SECONDS = 6;
function Player({ people: given, first, onClose }) {
  const L = useText();
  const me = useMine();
  const [people] = useState(given); // the order must not move while watching
  const [who, setWho] = useState(() => Math.max(0, people.findIndex((g) => g.person.user_id === first)));
  const [n, setN] = useState(() => Math.max(0, people[Math.max(0, people.findIndex((g) => g.person.user_id === first))].items.findIndex((s) => !s.seen)));
  const [gone, setGone] = useState([]);
  const [held, setHeld] = useState(false);
  const [text, setText] = useState('');
  const [viewers, setViewers] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [run, busy] = useTry();
  const bar = useRef(null);
  const video = useRef(null);
  const group = people[who];
  const story = group.items[n];
  const media = story.media[0] || {};
  const [url, failed] = useFile(media.path);
  const [ready, setReady] = useState(false);
  const mine = group.person.user_id === me.user_id;
  const stop = held || !!viewers || !!reporting || !!text || busy;
  const close = useRef(onClose); close.current = onClose;

  const step = useCallback((by) => {
    let [w, i] = [who, n + by];
    for (;;) {
      if (i < 0) { w -= 1; if (w < 0) { [w, i] = [0, 0]; break; } i = people[w].items.length - 1; }
      if (i >= people[w].items.length) { w += 1; i = 0; if (w >= people.length) { close.current(); return; } }
      if (!gone.includes(people[w].items[i].id)) break;
      i += by;
    }
    setReady(false); setWho(w); setN(i);
  }, [who, n, people, gone]);
  useEffect(() => { if (!mine) api.watch(story.id, 0, false).catch(() => {}); }, [story.id, mine]);
  // Photos stay six seconds; clips as long as they last.
  useEffect(() => {
    if (video.current) { if (stop) video.current.pause(); else video.current.play().catch(() => {}); }
    if (media.type === 'video' || stop || !ready) return undefined;
    const from = Number(bar.current?.dataset.at || 0); const t0 = performance.now(); let raf;
    const tick = () => { const p = from + (performance.now() - t0) / (SECONDS * 1000); if (bar.current) { bar.current.dataset.at = p; bar.current.style.transform = `scaleX(${Math.min(1, p)})`; } if (p >= 1) step(1); else raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stop, ready, media.type, step, story.id]);
  useEffect(() => {
    const onKey = (e) => {
      if (viewers || reporting) return;
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); }
      if (e.target.tagName === 'TEXTAREA') return;
      const side = L.dir === 'rtl' ? -1 : 1;
      if (e.key === 'ArrowRight') step(side); if (e.key === 'ArrowLeft') step(-side);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  const reply = () => { const body = text.trim(); if (!body) return; run(async () => { const chat = await api.openChat(group.person.user_id); await api.send({ id: crypto.randomUUID(), chat_id: chat, kind: 'text', body: `${L('رد على قصتك', 'Reply to your story')}: ${body}` }); setText(''); say(L('وصل ردك إلى المحادثة', 'Your reply is in the chat')); loadChats().catch(() => {}); }); };
  const drop = () => run(async () => { await api.deletePost(story); setGone((g) => [...g, story.id]); say(L('حُذفت القصة', 'Story deleted')); step(1); });
  const down = useRef(0);
  const zone = (by) => ({ onPointerDown: () => { down.current = Date.now(); setHeld(true); }, onPointerUp: () => { setHeld(false); if (Date.now() - down.current < 300) step(by); }, onPointerCancel: () => setHeld(false), onPointerLeave: () => setHeld(false), onContextMenu: (e) => e.preventDefault() });
  const round = 'grid h-12 w-12 shrink-0 place-items-center rounded-full';
  return createPortal(
    <div data-zord-overlay dir={L.dir} role="dialog" aria-modal="true" aria-label={L(`قصة ${group.person.display_name}`, `${group.person.display_name}'s story`)} className="fixed inset-0 z-[83] bg-black text-white">
      <div className="relative mx-auto h-full max-w-[calc(100dvh*9/16)] select-none overflow-hidden">
        {failed ? <p className="absolute inset-0 grid place-items-center">{L('تعذّر تحميل القصة', 'Could not load this story')}</p> : !url ? <Busy className="h-full items-center" />
          : media.type === 'video' ? <video key={story.id} ref={video} src={url} autoPlay playsInline onEnded={() => step(1)} onTimeUpdate={(e) => { const v = e.currentTarget; if (bar.current && v.duration) bar.current.style.transform = `scaleX(${v.currentTime / v.duration})`; }} className="h-full w-full object-contain" />
          : <img key={story.id} src={url} alt="" onLoad={() => setReady(true)} className="h-full w-full object-contain" />}
        <button type="button" aria-label={L('السابقة', 'Previous')} className="absolute inset-y-0 start-0 w-1/3" {...zone(-1)} />
        <button type="button" aria-label={L('التالية', 'Next')} className="absolute inset-y-0 end-0 w-2/3" {...zone(1)} />
        <header className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent px-3 pb-8" style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
          <div className="flex gap-1">{group.items.map((s, i) => <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35"><span key={`${s.id}-${i === n}`} ref={i === n ? bar : undefined} data-at="0" className={`block h-full bg-white ${L.dir === 'rtl' ? 'origin-right' : 'origin-left'}`} style={{ transform: `scaleX(${i < n ? 1 : 0})` }} /></span>)}</div>
          <div className="mt-2 flex items-center gap-2.5">
            <Link to={at(`/u/${group.person.handle}`)} onClick={onClose} className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2.5"><Avatar person={group.person} size={38} /><span className="min-w-0"><b dir="auto" className="block truncate text-start text-[14.5px]">{group.person.display_name}</b><time className="block text-[12px] text-white/80">{formatRelativeTime(story.created_at, L.lang)}</time></span></Link>
            {!mine && <button type="button" aria-label={L('إبلاغ', 'Report')} className={`${round} pointer-events-auto`} onClick={() => setReporting({ kind: 'post', target: story.author_id, item: story.id })}><Flag size={18} /></button>}
            <button type="button" onClick={onClose} aria-label={L('إغلاق', 'Close')} className={`${round} pointer-events-auto`}><X size={24} /></button>
          </div>
        </header>
        <footer className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-10" style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
          {story.body && <p dir="auto" className="mb-3 text-center text-[16px] font-bold leading-relaxed">{story.body}</p>}
          {mine ? <div className="flex justify-between"><button type="button" onClick={() => run(async () => setViewers(await api.storyViewers(story.id)))} className="flex h-12 items-center gap-2 rounded-full px-3 text-[14px] font-bold"><Eye size={20} />{L(`${story.views} شاهدوها`, `${story.views} viewers`)}</button><button type="button" onClick={drop} aria-label={L('حذف القصة', 'Delete story')} className={round}><Trash2 size={20} /></button></div>
            : <div className="flex items-end gap-2"><textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enterToSend(reply)} maxLength={500} dir="auto" placeholder={L('رد على القصة', 'Reply to the story')} aria-label={L('رد على القصة', 'Reply to the story')} className="min-h-11 w-full resize-none rounded-[22px] border border-white/40 bg-black/40 px-4 py-[9px] text-[16px] leading-6 outline-none placeholder:text-white/70 focus:border-white" />{text.trim() && <button type="button" onClick={reply} disabled={busy} aria-label={L('إرسال', 'Send')} className={`${round} !h-11 !w-11 bg-primary text-primary-foreground`}><Send size={18} className="rtl:-scale-x-100" /></button>}</div>}
        </footer>
      </div>
      <Sheet open={!!viewers} onClose={() => setViewers(null)} title={L('شاهدوا قصتك', 'Who viewed it')}><div className="overflow-y-auto px-5 pb-5">{!viewers?.length ? <Empty title={L('لم يشاهدها أحد بعد', 'Nobody yet')} /> : viewers.map((p) => <PersonRow key={p.user_id} person={p} onOpen={onClose} />)}</div></Sheet>
      <ReportSheet what={reporting} onClose={() => setReporting(null)} />
    </div>, document.body);
}
