import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, BellOff, FileText, Image, MessageCircle, Mic, MonitorPlay, Phone, Pin, PinOff, Search, SquarePen, Star, Trash2, UserPlus, Users, Video, X, Archive } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { at } from '@/lib/chat/base';
import { togglePin, toggleQuiet, useDrafts, usePins, useQuiet } from '@/lib/chat/extras';
import { useLive } from '@/lib/chat/live';
import { loadFriends, useFriends } from '@/lib/chat/friends';
import { useMine } from '@/lib/chat/me';
import { readInvite } from '@/lib/chat/partySync';
import { plainText } from '@/lib/chat/rich';
import { formatRelativeTime } from '@/lib/relativeTime';
import NewGroup from './NewGroup';
import { ActionSheet, Avatar, Busy, Empty, Failed, Sheet, plain, solid, useHold, useText, useTry } from './ui';

// The list outlives the page, so coming back shows it at once.
let list = null;
let entered = false; // rows walk in once, not on every visit
const subs = new Set();
const setList = (next) => { list = next; subs.forEach((f) => f()); };
export const useChats = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => list);
export async function loadChats() { const rows = await api.chatList(); setList(rows); return rows; }
export const forgetChats = () => setList(null);

export function lastLine(last, mine, L) {
  if (!last) return L('ابدأ المحادثة', 'Say hello');
  if (last.deleted) return L('رسالة محذوفة', 'Deleted message');
  const what = { image: L('صورة', 'Photo'), video: L('مقطع', 'Clip'), audio: L('رسالة صوتية', 'Voice message'), file: L('ملف', 'File'), work: last.media?.title || L('عمل', 'Title') }[last.kind];
  if (last.kind === 'call') return last.media?.status === 'ended' ? L('مكالمة', 'Call') : mine ? L('لم يُجب على مكالمتك', 'No answer') : L('مكالمة فائتة', 'Missed call');
  const words = readInvite(last.body) ? L('دعوة للمشاهدة معا', 'Invitation to watch together') : plainText(last.body);
  return `${mine ? L('أنت: ', 'You: ') : last.from ? `${last.from}: ` : ''}${words || what || ''}`;
}
const LineIcon = ({ last }) => { const Icon = !last || last.deleted ? null : { image: Image, video: Video, audio: Mic, file: FileText, call: Phone, work: Star }[last.kind] || (readInvite(last.body) ? MonitorPlay : null); return Icon ? <Icon size={14} className="shrink-0 opacity-80" /> : null; };

function RowLink({ c, active, onHold, me, draft, pinned, quiet, L }) {
  const hold = useHold(onHold);
  return (
    <Link to={at(`/${c.id}`)} replace={!!active} draggable={false} aria-current={active === c.id ? 'page' : undefined} {...hold} className={`flex min-h-[74px] items-center gap-3.5 rounded-2xl px-2.5 py-2 [-webkit-touch-callout:none] ${active === c.id ? 'bg-primary/[0.18]' : 'hover:bg-ink/[0.05] active:bg-ink/[0.08]'}`}>
      <Avatar person={c.other} size={54} online={c.online} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span dir="auto" className="min-w-0 truncate text-start text-[15.5px] font-black text-foreground">{c.other.display_name}</span>
          {quiet && <BellOff size={13} aria-label={L('مكتومة', 'Muted')} className="shrink-0 text-muted-foreground" />}
          {c.last_at && <time className={`ms-auto shrink-0 text-[11.5px] ${c.unread && !quiet ? 'font-bold text-primary' : 'text-muted-foreground'}`}>{formatRelativeTime(c.last_at, L.lang)}</time>}
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={`flex min-w-0 flex-1 items-center gap-1.5 text-[13.5px] ${c.unread ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>
            {draft ? <span className="truncate"><b className="text-primary">{L('مسودة: ', 'Draft: ')}</b><bdi>{plainText(draft)}</bdi></span> : <><LineIcon last={c.last} /><span dir="auto" className="min-w-0 truncate text-start">{lastLine(c.last, c.last?.sender_id === me?.user_id, L)}</span></>}
          </span>
          {pinned && !c.unread && <Pin size={14} aria-label={L('مثبتة', 'Pinned')} className="shrink-0 text-muted-foreground" />}
          {c.unread > 0 && <span key={c.unread} aria-label={L(`${c.unread} غير مقروءة`, `${c.unread} unread`)} className={`chat-react grid h-[22px] min-w-[22px] shrink-0 place-items-center rounded-full px-1.5 text-[11.5px] font-black tabular-nums ${quiet ? 'bg-ink/25 text-foreground' : 'bg-primary text-primary-foreground'}`}>{c.unread > 99 ? '99+' : c.unread}</span>}
        </span>
      </span>
    </Link>
  );
}

export default function Chats({ active = '' }) {
  const [making, setMaking] = useState(''); // '' | 'new' | 'group'
  const L = useText();
  const me = useMine();
  const chats = useChats();
  const [archived, setArchived] = useState(() => { try { return JSON.parse(localStorage.getItem('zord-chat-archive')) || []; } catch { return []; } });
  const toggleArchive = (id) => {
    const next = archived.includes(id) ? archived.filter((x) => x !== id) : [...archived, id];
    setArchived(next);
    try { localStorage.setItem('zord-chat-archive', JSON.stringify(next)); } catch { /* lasts until the app closes */ }
  };
  const swiped = useRef(false);
  const pins = usePins(); const quiet = useQuiet(); const drafts = useDrafts();
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('all');
  const [held, setHeld] = useState(null);
  const [dropping, setDropping] = useState(null);
  const [run, busy] = useTry();
  const load = useCallback(() => { loadChats().then(() => setFailed(false), () => setFailed(true)); }, []);
  useEffect(load, [load]);
  const first = !entered;
  useEffect(() => { if (chats) entered = true; }, [chats]);
  useLive('message', load); useLive('unsent', load); useLive('edited', load); useLive('chat', load); useLive('read_self', load); useLive('resync', load);
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000); return () => clearInterval(t); }, [load]);
  const ask = q.trim().toLowerCase();
  const sorted = useMemo(() => {
    const place = (c) => { const i = pins.indexOf(c.id); return i < 0 ? 999 : i; };
    return [...(chats || [])].sort((a, b) => place(a) - place(b)); // the rest keep the server's order
  }, [chats, pins]);

  if (!chats) return failed ? <Failed onRetry={load} /> : <Busy />;
  const asks = chats.filter((c) => c.status === 'request' && !c.mine);
  // A search looks everywhere; otherwise an archived chat is only under its own filter.
  const shown = sorted.filter((c) => !asks.includes(c) && (ask || (only === 'archived') === archived.includes(c.id)) && (ask ? `${c.other.display_name} ${c.other.handle || ''}`.toLowerCase().includes(ask) : only === 'unread' ? c.unread > 0 || c.id === active : only === 'groups' ? c.group : only === 'online' ? c.online : only === 'pinned' ? pins.includes(c.id) : true));
  const online = chats.filter((c) => c.online);
  const row = (c, i) => (
    <motion.li key={c.id} layout="position" initial={first ? { opacity: 0, y: 18 } : false} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 38, delay: first ? Math.min(i, 9) * 0.03 : 0 }}>
      <motion.div drag="x" dragSnapToOrigin dragDirectionLock dragElastic={0.5} dragConstraints={{ left: 0, right: 0 }} style={{ touchAction: 'pan-y' }}
        onDragStart={() => { swiped.current = true; }}
        onDragEnd={(_, i) => { if (i.offset.x > 90) togglePin(c.id); else if (i.offset.x < -90) toggleArchive(c.id); setTimeout(() => { swiped.current = false; }, 50); }}
        onClickCapture={(e) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); } }}>
      <RowLink c={c} active={active} onHold={() => setHeld(c)} me={me} draft={active === c.id ? '' : drafts[c.id]} pinned={pins.includes(c.id)} quiet={quiet.includes(c.id)} L={L} />
      </motion.div>
    </motion.li>
  );
  const chip = (id, text) => <button key={id} type="button" aria-pressed={only === id} onClick={() => setOnly(id)} className={`min-h-9 rounded-full px-4 text-[13px] font-bold ${only === id ? 'bg-ink text-black' : 'bg-ink/[0.07] text-foreground'}`}>{text}</button>;
  const unreadChats = chats.filter((c) => c.unread > 0).length;
  return (
    <>
      {chats.length > 0 && <div className="mb-2 flex items-center gap-2 px-1">
        <div className="relative min-w-0 flex-1">
          <Search size={17} className="pointer-events-none absolute inset-y-0 start-4 my-auto text-ink/50" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="text" inputMode="search" enterKeyHint="search" placeholder={L('ابحث في المحادثات والرسائل', 'Search chats and messages')} aria-label={L('ابحث في المحادثات والرسائل', 'Search chats and messages')} className="h-12 w-full rounded-full bg-ink/[0.07] pe-10 ps-11 text-[16px] text-foreground outline-none placeholder:text-[14.5px] placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/70" />
          {q && <button type="button" onClick={() => setQ('')} aria-label={L('مسح البحث', 'Clear search')} className="absolute inset-y-0 end-0 grid w-11 place-items-center text-ink/60"><X size={17} /></button>}
        </div>
        <button type="button" onClick={() => setMaking('new')} aria-label={L('محادثة جديدة', 'New chat')} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground active:scale-95"><SquarePen size={20} /></button>
      </div>}
      {!ask && chats.length > 2 && <div className="mb-2 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none] [&>button]:shrink-0" role="group" aria-label={L('تصفية', 'Filter')}>{chip('all', L('الكل', 'All'))}{chip('unread', `${L('غير مقروءة', 'Unread')}${unreadChats ? ` ${unreadChats}` : ''}`)}{chip('online', L('متصلون', 'Online'))}{chip('pinned', L('المثبتة', 'Pinned'))}{archived.length > 0 && chip('archived', `${L('المؤرشفة', 'Archived')} ${archived.length}`)}{chip('groups', L('المجموعات', 'Groups'))}</div>}
      {!ask && !active && online.length > 1 && only === 'all' && (
        <section aria-label={L('متصلون الآن', 'Online now')} className="mb-1 flex gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
          {online.map((c) => <Link key={c.id} to={at(`/${c.id}`)} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5 rounded-2xl py-1.5 active:bg-ink/[0.07]"><Avatar person={c.other} size={54} online /><span dir="auto" className="w-full truncate px-1 text-center text-[12px] font-bold">{c.other.display_name}</span></Link>)}
        </section>
      )}
      {!chats.length ? (
        <Empty Icon={MessageCircle} title={L('لا محادثات بعد', 'No chats yet')} note={L('أضف صديقا بالاسم أو أرسل له رابطك.', 'Add a friend by name, or send them your link.')}>
          <Link to={at('/people')} className={solid}><UserPlus size={16} />{L('إضافة أصدقاء', 'Add friends')}</Link>
        </Empty>
      ) : <>
        {asks.length > 0 && !ask && <section className="mb-3 rounded-2xl bg-primary/10 p-1"><h2 className="px-3 pb-1 pt-2 text-[13px] font-black text-primary">{L('طلبات مراسلة', 'Message requests')}</h2><ul>{asks.map(row)}</ul></section>}
        {shown.length > 0 ? <ul>{shown.map(row)}</ul> : !ask && <Empty title={only === 'archived' ? L('لا محادثات مؤرشفة', 'No archived chats') : only === 'unread' ? L('قرأت كل شيء', 'You are all caught up') : only === 'online' ? L('لا أحد متصل الآن', 'Nobody is online') : only === 'pinned' ? L('لا محادثات مثبتة', 'No pinned chats') : L('لا مجموعات بعد', 'No groups yet')}>{only === 'groups' && <button type="button" onClick={() => setMaking('group')} className={solid}><Users size={16} />{L('مجموعة جديدة', 'New group')}</button>}</Empty>}
        {ask.length > 1 && <Found q={ask} chats={chats} none={!shown.length} me={me} />}
      </>}
      <NewChat open={making === 'new'} onClose={() => setMaking('')} onGroup={() => setMaking('group')} />
      <NewGroup open={making === 'group'} onClose={() => setMaking('')} />
      <ActionSheet open={!!held} onClose={() => setHeld(null)} title={held?.other.display_name || ''} actions={held ? [
        { Icon: pins.includes(held.id) ? PinOff : Pin, label: pins.includes(held.id) ? L('إلغاء التثبيت', 'Unpin') : L('تثبيت في الأعلى', 'Pin to top'), run: () => togglePin(held.id) },
        { Icon: quiet.includes(held.id) ? Bell : BellOff, label: quiet.includes(held.id) ? L('إلغاء الكتم', 'Unmute') : L('كتم التنبيهات', 'Mute alerts'), run: () => toggleQuiet(held.id) },
        { Icon: Archive, label: archived.includes(held.id) ? L('إلغاء الأرشفة', 'Unarchive') : L('أرشفة', 'Archive'), run: () => toggleArchive(held.id) },
        held.unread > 0 && held.status === 'open' && { Icon: MessageCircle, label: L('اعتبارها مقروءة', 'Mark as read'), run: () => run(async () => { await api.markRead(held.id); await loadChats(); }) },
        !held.group && { Icon: Trash2, label: L('حذف المحادثة عند الطرفين', 'Delete chat for both'), danger: true, run: () => setDropping(held) },
      ] : []} />
      <Sheet open={!!dropping} onClose={() => setDropping(null)} title={L('حذف المحادثة؟', 'Delete this chat?')}>
        <div className="space-y-4 px-5 pb-5"><p className="text-[14px] leading-relaxed text-muted-foreground">{L('تُحذف كل الرسائل عندك وعنده، ولا يمكن استرجاعها.', 'Every message goes, for you and for them. This cannot be undone.')}</p>
          <div className="flex gap-2"><button type="button" className={`${plain} flex-1`} onClick={() => setDropping(null)}>{L('إلغاء', 'Cancel')}</button><button type="button" disabled={busy} className={`${solid} flex-1`} onClick={() => run(async () => { await api.setChat(dropping.id, 'delete'); setDropping(null); await loadChats(); })}>{L('حذف المحادثة', 'Delete chat')}</button></div></div>
      </Sheet>
    </>
  );
}

/** Words found inside messages, under the chats whose name fits. */
function Found({ q, chats, none, me }) {
  const L = useText();
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const ids = chats.map((c) => c.id).join();
  useEffect(() => {
    let live = true; setRows(null); setFailed(false);
    const t = setTimeout(() => api.findMessages(q, ids.split(',')).then((r) => live && setRows(r.filter((m) => !readInvite(m.body))), () => live && setFailed(true)), 300);
    return () => { live = false; clearTimeout(t); };
  }, [q, ids]);
  if (failed) return <p className="px-3 py-4 text-[13.5px] text-muted-foreground">{L('تعذر البحث في الرسائل', 'Could not search the messages')}</p>;
  if (!rows) return <Busy className="py-6" />;
  if (!rows.length) return none ? <Empty title={L('لا نتائج', 'Nothing found')} /> : null;
  return (
    <section className="mt-3"><h2 className="mb-1 px-3 text-[13px] font-black text-muted-foreground">{L('في الرسائل', 'In messages')}</h2>
      <ul>{rows.map((m) => { const c = chats.find((x) => x.id === m.chat_id); if (!c) return null; const text = plainText(m.body); const i = text.toLowerCase().indexOf(q); const from = Math.max(0, i - 24); return (
        <li key={m.id}><Link to={at(`/${c.id}`)} state={{ message: m.id, at: m.created_at }} className="flex min-h-[62px] items-center gap-3 rounded-2xl px-2.5 py-1.5 hover:bg-ink/[0.05] active:bg-ink/[0.08]">
          <Avatar person={c.other} size={42} />
          <span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><b dir="auto" className="min-w-0 flex-1 truncate text-start text-[14px]">{c.other.display_name}</b><time className="text-[11.5px] text-muted-foreground">{formatRelativeTime(m.created_at, L.lang)}</time></span>
            <span dir="auto" className="block truncate text-start text-[13.5px] text-muted-foreground">{m.sender_id === me?.user_id ? L('أنت: ', 'You: ') : ''}{from > 0 && '…'}{i < 0 ? text : <>{text.slice(from, i)}<mark className="rounded bg-primary/30 text-foreground">{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>}</span></span>
        </Link></li>); })}</ul>
    </section>
  );
}

/** Who to write to: my friends, a group, or somebody new. */
function NewChat({ open, onClose, onGroup }) {
  const L = useText();
  const me = useMine();
  const navigate = useNavigate();
  const friends = useFriends()?.friends;
  const [run, busy] = useTry();
  useEffect(() => { if (open && me) loadFriends(me.user_id).catch(() => {}); }, [open, me?.user_id]);
  const talk = (p) => run(async () => { const id = await api.openChat(p.user_id); await loadChats(); onClose(); navigate(at(`/${id}`)); });
  const big = 'flex min-h-[62px] w-full items-center gap-3.5 rounded-2xl px-2 text-start text-[15px] font-bold hover:bg-ink/[0.05] active:bg-ink/[0.08]';
  const disc = 'grid h-11 w-11 place-items-center rounded-full bg-primary/20 text-primary';
  return (
    <Sheet open={open} onClose={onClose} title={L('محادثة جديدة', 'New chat')} tall>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-5">
        <button type="button" className={big} onClick={onGroup}><span className={disc}><Users size={20} /></span>{L('مجموعة جديدة', 'New group')}</button>
        <button type="button" className={big} onClick={() => { onClose(); navigate(at('/people')); }}><span className={disc}><UserPlus size={20} /></span>{L('إضافة أصدقاء', 'Add friends')}</button>
        <h3 className="mb-1 mt-3 px-2 text-[13px] font-black text-muted-foreground">{L('أصدقاؤك', 'Your friends')}</h3>
        {!friends ? <Busy className="py-8" /> : !friends.length ? <p className="px-2 py-3 text-[13.5px] text-muted-foreground">{L('لا أحد بعد.', 'Nobody yet.')}</p>
          : friends.map((p) => <button key={p.user_id} type="button" disabled={busy} onClick={() => talk(p)} className={big}><Avatar person={p} size={44} /><span className="min-w-0"><span dir="auto" className="block truncate text-start">{p.display_name}</span><span dir="ltr" className="block text-start text-[12.5px] font-normal text-muted-foreground">@{p.handle}</span></span></button>)}
      </div>
    </Sheet>
  );
}
