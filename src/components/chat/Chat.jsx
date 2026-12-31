import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { at } from '@/lib/chat/base';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import {
  ArrowDown, ArrowRight, Ban, Check, CheckCheck, Clock, Copy, Download, FileText, Flag, Mic, MoreHorizontal, MoreVertical, Paperclip, Phone, Pencil, PhoneMissed,
  LogOut, MonitorPlay, Reply, RotateCcw, Send, Timer, Trash2, Users, Video, X,
} from 'lucide-react';
import * as api from '@/lib/chat/api';
import { on, useLive } from '@/lib/chat/live';
import { useMine } from '@/lib/chat/me';
import { startCall } from '@/lib/chat/call';
import { MAX_BYTES, recordVoice, sendFile, sendVoice } from '@/lib/chat/media';
import { listenFiles, offerFile } from '@/lib/chat/direct';
import { readInvite } from '@/lib/chat/partySync';
import { openRoom } from '@/lib/chat/room';
import { clock, errorText, fileSize, layoutMessages, linkParts, mergeMessages, onlyEmoji } from '@/lib/chat/format';
import { enterToSend } from '@/lib/enterToSend';
import { copyText } from '@/lib/clipboard';
import VoiceNote from './VoiceNote';
import { loadChats, useChats } from './Chats';
import GroupSheet from './GroupSheet';
import Transfers from './Transfers';
import WatchPick from './WatchPick';
import { InviteCard, WatchingBar, useWatching } from './Watching';
import WorkCard from './WorkCard';
import { ActionSheet, Avatar, Busy, Clip, Empty, Failed, Photo, ReportSheet, Sheet, Viewer, field, iconBtn, plain, say, solid, useText, useTry } from './ui';

const cache = new Map(); // chat id -> messages, so a chat opens at once the second time
export const REACTIONS = ['❤️', '😂', '🔥', '😮', '😢', '👍'];
export const forgetMessages = () => cache.clear();

export default function Chat({ id, split }) {
  const L = useText();
  const me = useMine();
  const chats = useChats();
  const chat = chats?.find((c) => c.id === id);
  const navigate = useNavigate();
  const [messages, setAll] = useState(() => cache.get(id) || null);
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState(false);
  const [older, setOlder] = useState(true);
  const [typing, setTyping] = useState(false);
  const [here, setHere] = useState(false);
  const [readAt, setReadAt] = useState(null);
  const [reply, setReply] = useState(null);
  const [editing, setEditing] = useState(null);
  const [below, setBelow] = useState(null); // null at the newest message, else how many came since
  const [opened] = useState(() => new Date(Date.now() - 1500).toISOString()); // what is newer than this arrives with a motion
  const [menu, setMenu] = useState(null); // 'chat' or a message
  const [timer, setTimer] = useState(false);
  const [reporting, setReporting] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [people, setPeople] = useState(null); // of a group, by id
  const [group, setGroup] = useState(false);
  const [run] = useTry();
  const [room, setRoom] = useState(null);
  const [watch, setWatch] = useState(false);
  const watching = useWatching(room);
  const typed = useRef(0);
  const myId = me?.user_id;

  const set = useCallback((change) => setAll((now) => {
    const next = change(now || []);
    cache.set(id, next.filter((m) => !m.local));
    return next;
  }), [id]);
  const read = useCallback(() => { if (document.visibilityState === 'visible') api.markRead(id).catch(() => {}); }, [id]);
  const load = useCallback(async () => {
    try {
      const [rows, all] = await Promise.all([api.messages(id), loadChats()]);
      if (!all.some((c) => c.id === id)) { setMissing(true); return; }
      setFailed(false); setOlder(rows.length === 40);
      set((now) => mergeMessages(now.filter((m) => m.local || (rows.length && m.created_at < rows[0].created_at)), rows));
      read();
    } catch { setFailed(true); }
  }, [id, set, read]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (chat) setReadAt((r) => (r && r > (chat.other_read || '') ? r : chat.other_read)); }, [chat]);
  useEffect(() => {
    const f = () => read();
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [read]);

  useLive('resync', load);
  useLive('message', (m) => {
    if (m.chat_id !== id) return;
    set((now) => mergeMessages(now, [m]));
    if (m.sender_id !== myId) { setTyping(false); read(); setBelow((n) => (n === null ? n : n + 1)); }
  });
  useLive('unsent', (u) => { if (u.chat_id === id) set((now) => now.map((m) => (m.id === u.id ? { ...m, body: null, media: null, deleted_at: 'now' } : m))); });
  useLive('reaction', (r) => { if (r.chat_id === id) set((now) => now.map((m) => (m.id === r.id ? { ...m, reactions: r.reactions } : m))); });
  useLive('edited', (e) => { if (e.chat_id === id) set((now) => now.map((m) => (m.id === e.id ? { ...m, body: e.body, edited_at: e.edited_at } : m))); });
  useLive('read', (r) => { if (r.chat_id === id) setReadAt(r.at); });
  useLive('chat', (c) => { if (c.chat_id === id) { if (c.action === 'delete' || c.action === 'leave') { forgetOne(id); navigate(at(), { replace: true }); } else { loadChats().catch(() => {}); if (c.action === 'members') loadPeople(); } } });
  const isGroup = !!chat?.group;
  const loadPeople = useCallback(() => { if (isGroup) api.groupMembers(id).then((rows) => setPeople(new Map(rows.map((p) => [p.user_id, p]))), () => {}); }, [id, isGroup]);
  useEffect(loadPeople, [loadPeople]);

  // Typing, "in the chat now", watching together and direct files speak in the chat's room.
  const writable = !!chat && !chat.blocked;
  const online = me?.settings?.show_online !== false;
  useEffect(() => {
    if (!writable || !myId) return undefined;
    const r = openRoom(id, myId);
    let quiet;
    r.on('typing', (p) => { setTyping(p.by || true); clearTimeout(quiet); quiet = setTimeout(() => setTyping(false), 3500); });
    r.onHere((all) => setHere(all.some((k) => k !== myId)));
    listenFiles(r, id);
    setRoom(r);
    return () => { clearTimeout(quiet); setRoom(null); setHere(false); setTyping(false); r.close(); };
  }, [id, writable, myId]);
  // "Here" is only true while the page is in front.
  useEffect(() => {
    if (!room || !online) return undefined;
    const f = () => (document.visibilityState === 'visible' ? room.markHere() : room.markAway());
    f();
    document.addEventListener('visibilitychange', f);
    return () => { document.removeEventListener('visibilitychange', f); room.markAway(); };
  }, [room, online]);
  const onType = () => {
    if (Date.now() - typed.current < 2000 || chat?.status !== 'open') return;
    typed.current = Date.now();
    room?.send('typing', { by: myId });
  };

  /** Show it now, send it, and keep it with a retry if it does not arrive. */
  const push = useCallback(async (draft, prepare) => {
    const m = { id: crypto.randomUUID(), chat_id: id, sender_id: myId, created_at: new Date().toISOString(), ...draft, local: 'sending', prepare };
    set((now) => mergeMessages(now, [m]));
    const attempt = async (row) => {
      set((now) => now.map((x) => (x.id === row.id ? { ...x, local: 'sending' } : x)));
      try {
        const media = prepare && !row.media?.path ? await prepare((p) => set((now) => now.map((x) => (x.id === row.id ? { ...x, progress: p } : x)))) : row.media;
        const kind = prepare ? media.type : row.kind;
        row = { ...row, media, kind };
        const { origin: _file, ...plainRow } = row;
        const saved = await api.send(plainRow);
        set((now) => mergeMessages(now, [saved]));
        loadChats().catch(() => {});
      } catch (e) {
        say(errorText(e, L.lang));
        if (e.message === 'too_big' && m.origin && !isGroup && here) { set((now) => now.filter((x) => x.id !== row.id)); offerFile(id, myId, m.origin); return; }
        const over = /request_wait|not_allowed|too_big|bad_|no_room/.test(e.message);
        set((now) => (over ? now.filter((x) => x.id !== row.id) : now.map((x) => (x.id === row.id ? { ...row, local: 'failed', retry: () => attempt(row) } : x))));
      }
    };
    await attempt(m);
  }, [id, myId, set, L.lang, isGroup, here]);
  const react = (m, emoji) => {
    const before = m.reactions || {};
    const next = before[myId] === emoji ? null : emoji;
    const put = (reactions) => set((now) => now.map((x) => (x.id === m.id ? { ...x, reactions } : x)));
    const { [myId]: _, ...rest } = before;
    put(next ? { ...rest, [myId]: next } : rest);
    if (next) navigator.vibrate?.(12);
    api.react(m.id, next).catch((e) => { put(before); say(errorText(e, L.lang)); });
  };
  const sendText = (body) => {
    typed.current = 0; // the next key says "typing" at once
    if (editing) {
      const was = editing; setEditing(null);
      if (body === was.body) return;
      set((now) => now.map((x) => (x.id === was.id ? { ...x, body, edited_at: 'now' } : x)));
      api.edit(was.id, body).catch((e) => { set((now) => now.map((x) => (x.id === was.id ? was : x))); say(errorText(e, L.lang)); });
      return;
    }
    toEnd(); push({ kind: 'text', body, reply_to: reply?.id || null }); setReply(null); };
  const sendFiles = (files) => {
    [...files].slice(0, 10).forEach((file) => {
      // Too big for the server: straight to the other device, if they are here.
      if (file.size > MAX_BYTES && !file.type.startsWith('image/') && !file.type.startsWith('video/')) { sendDirect(file); return; }
      const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'file';
      push({ kind, media: { name: file.name, size: file.size }, reply_to: null, origin: file }, (p) => sendFile(file, `chat/${id}/${myId}`, { onProgress: p }));
    });
  };
  const sendDirect = (file) => {
    if (isGroup || !here) { say(errorText('too_big', L.lang)); return; }
    try { offerFile(id, myId, file); } catch (e) { say(errorText(e, L.lang)); }
  };
  const sendSound = (sound) => push({ kind: 'audio', media: { dur: sound.dur, bars: sound.bars } }, () => sendVoice(sound, `chat/${id}/${myId}`));

  const box = useRef(null);
  const loadingOlder = useRef(false);
  const toEnd = () => box.current?.scrollTo({ top: 0, behavior: 'smooth' });
  /** Go to a quoted message and light it up. */
  const jump = (target) => {
    const el = document.getElementById(`m-${target}`);
    if (!el) { say(L('الرسالة أقدم من المعروض هنا', 'That message is older than what is shown')); return; }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('chat-found'); void el.offsetWidth; el.classList.add('chat-found');
  };
  const onScroll = async () => {
    const el = box.current;
    if (el) { const up = el.scrollTop < -240; setBelow((n) => (up ? n ?? 0 : null)); }
    if (!el || !older || loadingOlder.current || !messages?.length) return;
    if (el.scrollHeight - el.clientHeight + el.scrollTop > 400) return; // column-reverse counts down from 0
    loadingOlder.current = true;
    try { const rows = await api.messages(id, messages[0].created_at); setOlder(rows.length === 40); set((now) => mergeMessages(now, rows)); } catch { /* the next scroll retries */ } finally { loadingOlder.current = false; }
  };
  const rows = useMemo(() => layoutMessages(messages || []).reverse(), [messages]);
  const byId = useMemo(() => new Map((messages || []).map((m) => [m.id, m])), [messages]);
  const lastRead = useMemo(() => rows.find(({ m }) => m.sender_id === myId && !m.local && m.kind !== 'call' && readAt && m.created_at <= readAt)?.m.id, [rows, readAt, myId]);

  if (missing) return <Empty title={L('هذه المحادثة لم تعد موجودة', 'This chat is gone')}><Link to={at()} className={solid}>{L('كل المحادثات', 'All chats')}</Link></Empty>;
  if (failed && !messages) return <Failed onRetry={load} />;
  if (!chat || !messages) return <Busy className="h-full items-center" />;
  const other = chat.other;
  const waiting = chat.status === 'request';
  const start = (kind) => startCall(id, other, kind).catch((e) => say(errorText(e, L.lang)));
  const act = (action) => run(async () => { await api.setChat(id, action); await loadChats(); });
  const status = isGroup ? (typing && people?.get(typing) ? L(`${people.get(typing).display_name} يكتب…`, `${people.get(typing).display_name} is typing…`) : L(`الأعضاء: ${other.members}`, `${other.members} members`)) : typing ? L('يكتب…', 'typing…') : here ? L('هنا الآن', 'here now') : chat.online ? L('متصل', 'online') : `@${other.handle}`;
  const answer = (m) => { setEditing(null); setReply(m); setTimeout(() => document.getElementById('chat-compose')?.focus(), 60); };
  const msg = menu && menu !== 'chat' ? menu : null;

  return (
    <div className="chat-chat relative flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1 border-b border-ink/[0.09] px-1.5 py-1.5">
        {!split && <button type="button" onClick={() => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(at(), { replace: true }))} aria-label={L('رجوع', 'Back')} className={iconBtn}><ArrowRight size={21} className="ltr:rotate-180" /></button>}
        <Who other={other} onGroup={() => setGroup(true)}>
          <Avatar person={other} size={40} online={!isGroup && (here || chat.online)} />
          <span className="min-w-0">
            <span dir="auto" className="block truncate text-start text-[15px] font-black leading-tight">{other.display_name}</span>
            <span dir={isGroup || typing || here || chat.online ? undefined : 'ltr'} aria-live="polite" className={`block truncate text-start text-[12px] ${typing || here ? 'text-primary' : 'text-muted-foreground'}`}>{status}</span>
          </span>
        </Who>
        {chat.friend && !chat.blocked && <>
          <button type="button" onClick={() => start('audio')} aria-label={L('اتصال صوتي', 'Voice call')} className={iconBtn}><Phone size={19} /></button>
          <button type="button" onClick={() => start('video')} aria-label={L('اتصال فيديو', 'Video call')} className={iconBtn}><Video size={21} /></button>
        </>}
        <button type="button" onClick={() => setMenu('chat')} aria-label={L('خيارات المحادثة', 'Chat options')} className={iconBtn}><MoreVertical size={19} /></button>
      </header>
      {writable && <WatchingBar chat={id} now={watching} />}

      <div ref={box} onScroll={onScroll} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-3">
        <AnimatePresence initial={false}>{typing && <motion.div key="typing" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="shrink-0 overflow-hidden"><span aria-hidden="true" className="chat-bubble mt-2.5 inline-block text-muted-foreground"><span className="chat-dots"><i /><i /><i /></span></span></motion.div>}</AnimatePresence>
        {rows.map(({ m, newDay, joined }) => (
          <div key={m.id} id={`m-${m.id}`} className={`rounded-xl ${newDay ? '' : joined ? 'mt-[3px]' : 'mt-2.5'}`}>
            {newDay && <p className="py-4 text-center text-[12px] font-bold text-muted-foreground">{dayName(m.created_at, L)}</p>}
            <Bubble m={m} mine={m.sender_id === myId} quoted={m.reply_to ? byId.get(m.reply_to) || {} : null} myId={myId} other={other} people={isGroup ? people : null} joined={joined} L={L} fresh={m.created_at > opened} onQuote={jump} onReact={chat.status === 'open' && !chat.blocked ? (e) => react(m, e) : null} onReply={chat.status === 'open' && !chat.blocked ? () => answer(m) : null} onMenu={() => setMenu(m)} onPhoto={setPhoto} onCall={chat.friend ? start : null} />
            {lastRead === m.id && <p className="mt-0.5 flex justify-end gap-1 pe-1 text-[11.5px] text-muted-foreground"><CheckCheck size={14} className="text-primary" />{L('قُرئت', 'Read')}</p>}
          </div>
        ))}
        {!older && chat.ttl_hours && <p className="pb-2 text-center text-[12px] text-muted-foreground">{L('الرسائل هنا تختفي بعد مدة', 'Messages here disappear after a while')}</p>}
        {!rows.length && <Empty title={isGroup ? L('المجموعة جاهزة', 'The group is ready') : L(`ابدأ الكلام مع ${other.display_name}`, `Say hello to ${other.display_name}`)} note={waiting ? L('تصله رسالة واحدة كطلب، وتكملان بعد أن يقبل.', 'They get one message as a request. You can go on once they accept.') : ''} />}
      </div>

      <div className="relative z-[2] h-0"><AnimatePresence>{below !== null && (
        <motion.button key="down" type="button" onClick={toEnd} initial={{ scale: 0, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0, y: 20 }} transition={{ type: 'spring', stiffness: 480, damping: 30 }} aria-label={below ? L(`إلى الأحدث، الجديد: ${below}`, `To the newest, ${below} new`) : L('إلى الأحدث', 'To the newest')}
          className="absolute bottom-3 end-3 grid h-11 min-w-11 grid-flow-col place-items-center gap-1 rounded-full bg-primary px-3 text-[13px] font-black tabular-nums text-primary-foreground shadow-lg"><ArrowDown size={19} />{below > 0 && below}</motion.button>)}</AnimatePresence></div>
      {writable && !isGroup && <Transfers chat={id} name={other.display_name} />}
      {chat.blocked ? <p className="border-t border-ink/[0.09] px-4 py-5 text-center text-[13.5px] text-muted-foreground">{L('المراسلة متوقفة بينكما', 'You cannot message each other')}</p>
        : waiting && !chat.mine ? (
          <div className="border-t border-ink/[0.09] px-4 py-3">
            <p className="mb-3 text-center text-[13.5px] text-muted-foreground">{L(`${other.display_name} يريد مراسلتك. لن يعرف أنك رأيت الرسالة قبل أن تقبل.`, `${other.display_name} wants to message you. They will not know you saw this until you accept.`)}</p>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className={solid} onClick={() => act('accept')}>{L('قبول', 'Accept')}</button>
              <button type="button" className={plain} onClick={() => setConfirm(true)}>{L('حذف', 'Delete')}</button>
              <button type="button" className={`${plain} text-danger`} onClick={() => run(async () => { await api.block(myId, other.user_id); await loadChats(); })}>{L('حظر', 'Block')}</button>
            </div>
          </div>
        ) : waiting && messages.length ? <p className="border-t border-ink/[0.09] px-4 py-5 text-center text-[13.5px] text-muted-foreground">{L('أُرسل طلبك. تكملان بعد أن يقبل.', 'Your request was sent. You can go on once they accept.')}</p>
        : <Composer key={editing ? `edit-${editing.id}` : id} chat={id} editing={editing} onDropEdit={() => setEditing(null)} textOnly={waiting} reply={reply} replyName={reply?.sender_id === myId ? L('رسالتك', 'your message') : isGroup ? people?.get(reply?.sender_id)?.display_name : other.display_name} onDropReply={() => setReply(null)} onType={onType} onText={sendText} onFiles={sendFiles} onSound={sendSound} onWatch={chat.status === 'open' && (isGroup || chat.friend) ? () => setWatch(true) : null} />}

      <ActionSheet open={menu === 'chat'} onClose={() => setMenu(null)} title={other.display_name} actions={[
        isGroup && { Icon: Users, label: L('الأعضاء', 'Members'), run: () => setGroup(true) },
        chat.status === 'open' && !chat.blocked && (isGroup || chat.friend) && { Icon: MonitorPlay, label: L('المشاهدة معا', 'Watch together'), run: () => setWatch(true) },
        chat.status === 'open' && (!isGroup || chat.mine) && { Icon: Timer, label: L('الرسائل المختفية', 'Disappearing messages'), run: () => setTimer(true) },
        !isGroup && { Icon: Flag, label: L('إبلاغ عن الحساب', 'Report account'), run: () => setReporting({ kind: 'user', target: other.user_id }) },
        isGroup && { Icon: LogOut, label: L('مغادرة المجموعة', 'Leave group'), danger: true, run: () => run(async () => { await api.setChat(id, 'leave'); forgetOne(id); navigate(at(), { replace: true }); await loadChats(); }) },
        !isGroup && !chat.blocked && { Icon: Ban, label: L('حظر', 'Block'), danger: true, run: () => run(async () => { await api.block(myId, other.user_id); await loadChats(); say(L('حُظر الحساب', 'Account blocked')); }) },
        (!isGroup || chat.mine) && { Icon: Trash2, label: isGroup ? L('حذف المجموعة عند الجميع', 'Delete group for everyone') : L('حذف المحادثة عند الطرفين', 'Delete chat for both'), danger: true, run: () => setConfirm(true) },
      ]} />
      <ActionSheet open={!!msg} onClose={() => setMenu(null)} title={L('الرسالة', 'Message')} head={msg && chat.status === 'open' && !chat.blocked && (
        <div className="flex justify-between px-4 pb-2">{REACTIONS.map((e, i) => <motion.button key={e} type="button" initial={{ scale: 0, y: 24 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 20, delay: 0.05 + i * 0.035 }} whileTap={{ scale: 1.5 }} aria-pressed={msg.reactions?.[myId] === e} aria-label={L(`تفاعل ${e}`, `React ${e}`)} onClick={() => { react(msg, e); setMenu(null); }} className={`grid h-12 w-12 place-items-center rounded-full text-[27px] ${msg.reactions?.[myId] === e ? 'bg-primary/25' : 'bg-ink/[0.06]'}`}>{e}</motion.button>)}</div>)} actions={msg ? [
        chat.status === 'open' && !chat.blocked && { Icon: Reply, label: L('رد', 'Reply'), run: () => answer(msg) },
        msg.sender_id === myId && msg.kind === 'text' && !readInvite(msg.body) && !chat.blocked && Date.now() - Date.parse(msg.created_at) < 3600000 && { Icon: Pencil, label: L('تعديل', 'Edit'), run: () => { setReply(null); setEditing(msg); } },
        msg.body && { Icon: Copy, label: L('نسخ', 'Copy'), run: () => copyText(msg.body).then(() => say(L('نُسخت', 'Copied'))) },
        msg.sender_id === myId && { Icon: Trash2, label: isGroup ? L('حذف عند الجميع', 'Delete for everyone') : L('حذف عند الطرفين', 'Delete for both'), danger: true, run: () => run(async () => { await api.unsend(msg.id); set((now) => now.map((x) => (x.id === msg.id ? { ...x, body: null, media: null, deleted_at: 'now' } : x))); await api.removeFiles([msg.media?.path, msg.media?.poster]); }) },
        msg.sender_id !== myId && { Icon: Flag, label: L('إبلاغ', 'Report'), run: () => setReporting({ kind: 'message', target: msg.sender_id, item: msg.id }) },
      ] : []} />
      <ActionSheet open={timer} onClose={() => setTimer(false)} title={L('تختفي الرسائل الجديدة بعد', 'New messages disappear after')} actions={[['ttl_24', 24, L('24 ساعة', '24 hours')], ['ttl_168', 168, L('7 أيام', '7 days')], ['ttl_0', null, L('لا تختفي', 'Never')]].map(([a, h, label]) => ({ Icon: (chat.ttl_hours || null) === h ? Check : Clock, label, run: () => act(a) }))} />
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={L('حذف المحادثة؟', 'Delete this chat?')}>
        <div className="space-y-4 px-5 pb-5">
          <p className="text-[14px] leading-relaxed text-muted-foreground">{isGroup ? L('تُحذف كل الرسائل عند كل الأعضاء، ولا يمكن استرجاعها.', 'Every message goes, for every member. This cannot be undone.') : L('تُحذف كل الرسائل عندك وعنده، ولا يمكن استرجاعها.', 'Every message goes, for you and for them. This cannot be undone.')}</p>
          <button type="button" className={`${solid} w-full`} onClick={() => run(async () => {
            const mine = (messages || []).filter((m) => m.sender_id === myId).flatMap((m) => [m.media?.path, m.media?.poster]);
            await api.setChat(id, 'delete'); forgetOne(id); setConfirm(false);
            navigate(at(), { replace: true }); await api.removeFiles(mine); await loadChats();
          })}>{L('حذف المحادثة', 'Delete chat')}</button>
        </div>
      </Sheet>
      <ReportSheet what={reporting} onClose={() => setReporting(null)} />
      <WatchPick open={watch} chat={id} onClose={() => setWatch(false)} />
      <Viewer url={photo} onClose={() => setPhoto(null)} />
      {isGroup && <GroupSheet open={group} chat={chat} people={people} onClose={() => setGroup(false)} />}
    </div>
  );
}
function Who({ other, onGroup, children }) {
  const look = 'flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1 text-start';
  return other.handle ? <Link to={at(`/u/${other.handle}`)} className={look}>{children}</Link> : <button type="button" onClick={onGroup} className={look}>{children}</button>;
}
const forgetOne = (id) => cache.delete(id);
on('chat', (c) => { if (c.action === 'delete' || c.action === 'leave') forgetOne(c.chat_id); });

function dayName(at, L) {
  const d = new Date(at); const now = new Date();
  const days = Math.round((Date.parse(now.toDateString()) - Date.parse(d.toDateString())) / 86400000);
  if (days <= 0) return L('اليوم', 'Today');
  if (days === 1) return L('أمس', 'Yesterday');
  return d.toLocaleDateString(L.lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', { weekday: days < 7 ? 'long' : undefined, day: 'numeric', month: 'long' });
}
const quoteText = (m, L) => (m.deleted_at || !m.kind ? L('رسالة غير متاحة', 'Message not available') : readInvite(m.body) ? L('دعوة للمشاهدة معا', 'Invitation to watch together') : m.body || { image: L('صورة', 'Photo'), video: L('مقطع', 'Clip'), audio: L('رسالة صوتية', 'Voice message'), file: m.media?.name || L('ملف', 'File'), work: m.media?.title }[m.kind] || '');

/** Pull a message toward the middle to answer it. */
function Pull({ on, L, mine, children }) {
  const x = useMotionValue(0);
  const way = (L.dir === 'rtl') === !mine ? -1 : 1; // away from its own edge
  const show = useTransform(x, [0, way * 46], [0, 1]);
  const past = useRef(false);
  const from = useRef(null);
  const end = (go) => { if (!from.current) return; from.current = null; animate(x, 0, { type: 'spring', stiffness: 520, damping: 34 }); if (go && past.current) on(); past.current = false; };
  if (!on) return children;
  return (
    <div className="relative" style={{ touchAction: 'pan-y' }}
      onTouchStart={(e) => { const t = e.touches[0]; from.current = { x: t.clientX, y: t.clientY, go: null }; }}
      onTouchMove={(e) => {
        const f = from.current; if (!f) return;
        const t = e.touches[0]; const dx = t.clientX - f.x; const dy = t.clientY - f.y;
        if (f.go === null && Math.hypot(dx, dy) > 9) f.go = Math.abs(dx) > Math.abs(dy) * 1.6 && Math.sign(dx) === way;
        if (f.go === false) { from.current = null; return; }
        if (!f.go) return;
        const far = Math.max(0, dx * way - 9);
        x.set(way * Math.min(76, far * 0.75));
        if (far > 64 !== past.current) { past.current = far > 64; if (past.current) navigator.vibrate?.(10); }
      }}
      onTouchEnd={() => end(true)} onTouchCancel={() => end(false)}>
      <motion.span aria-hidden="true" style={{ opacity: show, scale: show }} className={`absolute inset-y-0 my-auto grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground ${way > 0 ? 'left-1' : 'right-1'}`}><Reply size={16} /></motion.span>
      <motion.div style={{ x }}>{children}</motion.div>
    </div>
  );
}

function Bubble({ m, mine, quoted, myId, other, people, joined, fresh, L, onMenu, onQuote, onReact, onReply, onPhoto, onCall }) {
  const time = new Date(m.created_at).toLocaleTimeString(L.lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
  if (m.kind === 'call') {
    const done = m.media?.status === 'ended';
    const text = done ? L(`مكالمة ${m.media.kind === 'video' ? 'فيديو' : 'صوتية'}، ${clock(m.media.secs)}`, `${m.media.kind === 'video' ? 'Video' : 'Voice'} call, ${clock(m.media.secs)}`)
      : mine ? L('لم يُجب', 'No answer') : L('مكالمة فائتة', 'Missed call');
    const Icon = done ? (m.media.kind === 'video' ? Video : Phone) : PhoneMissed;
    return (
      <div className="my-1 flex justify-center">
        <button type="button" disabled={!onCall} onClick={() => onCall(m.media.kind)} className="flex min-h-10 items-center gap-2 rounded-full bg-ink/[0.06] px-4 text-[12.5px] font-bold text-ink/80"><Icon size={15} className={done ? '' : 'text-danger'} />{text}<span className="font-normal text-muted-foreground">{time}</span></button>
      </div>
    );
  }
  const gone = !!m.deleted_at;
  const nameOf = (who) => (people ? people.get(who)?.display_name || L('عضو سابق', 'Former member') : other.display_name);
  const faces = gone ? [] : [...new Set(Object.values(m.reactions || {}))];
  const how = Object.keys(m.reactions || {}).length;
  const read = !gone && m.kind === 'text' ? readInvite(m.body) : null;
  const invite = read?.chat === m.chat_id ? read : null;
  const huge = !gone && m.kind === 'text' && !quoted && onlyEmoji(m.body);
  const visual = !gone && ['image', 'video'].includes(m.kind) && m.media?.path;
  return (
    <Pull on={!m.local && !gone ? onReply : null} mine={mine} L={L}>
    <div className={`group flex items-center gap-1 ${mine ? 'justify-end' : 'justify-start'} ${faces.length ? 'pb-4' : ''}`}>
      {mine && !m.local && !gone && <More onClick={onMenu} L={L} />}
      <div onDoubleClick={onReact && !m.local && !gone ? () => onReact('❤️') : undefined} className={`chat-bubble ${fresh ? 'chat-new' : ''} ${huge ? 'is-huge' : ''} ${mine ? 'is-mine' : ''} ${joined ? 'is-joined' : ''} ${gone ? 'is-gone' : ''} ${visual ? 'is-visual' : ''}`}>
        {people && !mine && !joined && <b dir="auto" className={`block text-start text-[12.5px] text-primary ${visual ? 'px-2 pt-1' : ''}`}>{nameOf(m.sender_id)}</b>}
        {quoted && !gone && (
          <button type="button" disabled={!quoted.id} onClick={() => onQuote(quoted.id)} className="chat-quote w-full text-start">
            <b>{quoted.sender_id === myId ? L('أنت', 'You') : quoted.sender_id ? nameOf(quoted.sender_id) : ''}</b>
            <span dir="auto" className="line-clamp-2">{quoteText(quoted, L)}</span>
          </button>
        )}
        {gone ? <span className="italic">{L('رسالة محذوفة', 'Deleted message')}</span>
          : m.local && m.prepare ? <Sending m={m} L={L} />
          : m.kind === 'image' ? <Photo item={m.media} onClick={onPhoto} alt={L('صورة، اضغط للتكبير', 'Photo, press to enlarge')} className="chat-media" />
          : m.kind === 'video' ? <Clip item={m.media} className="chat-media" />
          : m.kind === 'audio' ? <VoiceNote item={m.media} />
          : m.kind === 'file' ? <FileCard item={m.media} L={L} />
          : m.kind === 'work' ? <WorkCard work={m.media} />
          : m.kind === 'post' ? <span className="italic">{L('منشور لم يعد متاحا', 'A post that is no longer available')}</span>
          : invite ? <InviteCard chat={m.chat_id} invite={invite} />
          : <p dir="auto" className="selectable whitespace-pre-wrap break-words">{linkParts(m.body).map((p, i) => (p.href ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">{p.href}</a> : p.text))}</p>}
        <span className="chat-time">
          {m.expires_at && <Timer size={11} />}
          {m.edited_at && !gone && <span>{L('عُدّلت', 'edited')}</span>}
          <time>{time}</time>
          {mine && !gone && (m.local === 'sending' ? <Clock size={12} /> : !m.local && <Check size={13} />)}
        </span>
        {faces.length > 0 && <button type="button" disabled={!onReact} onClick={() => onReact(m.reactions[myId] || faces[0])} aria-label={L(`التفاعلات ${how}`, `${how} reactions`)} className={`absolute -bottom-4 flex h-7 items-center gap-0.5 rounded-full border-2 border-background bg-sheet px-1.5 text-[14px] leading-none text-foreground start-2`}>{faces.map((e) => <span key={e} className="chat-react">{e}</span>)}{how > 1 && <span className="ps-0.5 text-[11.5px] font-bold tabular-nums">{how}</span>}</button>}
      </div>
      {!mine && !gone && <More onClick={onMenu} L={L} />}
      {m.local === 'failed' && <button type="button" onClick={m.retry} aria-label={L('لم تُرسل، أعد المحاولة', 'Not sent, try again')} className="grid h-11 w-11 place-items-center text-danger"><RotateCcw size={18} /></button>}
    </div>
    </Pull>
  );
}
const More = ({ onClick, L }) => <button type="button" onClick={onClick} aria-label={L('خيارات الرسالة', 'Message options')} className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-ink/45 hover:text-ink group-hover:text-ink/80"><MoreHorizontal size={17} /></button>;
const Sending = ({ m, L }) => <p className="flex items-center gap-2"><Paperclip size={15} />{m.kind === 'audio' ? L('رسالة صوتية', 'Voice message') : <span dir="auto" className="max-w-[200px] truncate">{m.media?.name}</span>}{m.local === 'sending' && m.progress > 0 && m.progress < 1 && <span className="tabular-nums">{Math.round(m.progress * 100)}%</span>}</p>;

function FileCard({ item, L }) {
  const [run, busy] = useTry();
  const save = () => run(async () => {
    const link = document.createElement('a');
    link.href = `${await api.fileUrl(item.path)}&download=${encodeURIComponent(item.name || 'file')}`;
    link.rel = 'noopener'; link.download = item.name || 'file';
    link.click();
  });
  return (
    <button type="button" onClick={save} disabled={busy} className="flex min-w-[210px] items-center gap-3 py-1 text-start">
      <FileText size={26} className="shrink-0" />
      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-bold"><bdi>{item.name}</bdi></span><span className="block text-[12px] opacity-75">{fileSize(item.size)}</span></span>
      <Download size={18} className="shrink-0" aria-label={L('تنزيل', 'Download')} />
    </button>
  );
}

const drafts = new Map();
function Composer({ chat, editing, onDropEdit, textOnly, reply, replyName, onDropReply, onType, onText, onFiles, onSound, onWatch }) {
  const L = useText();
  const [text, setText] = useState(() => editing?.body || drafts.get(chat) || '');
  const [rec, setRec] = useState(null); // { secs, level }
  const recorder = useRef(null);
  const area = useRef(null);
  const files = useRef(null);
  const [run, busy] = useTry();
  useEffect(() => { if (!editing) drafts.set(chat, text); }, [chat, text, editing]);
  useEffect(() => { if (editing) { const el = area.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); } }, [editing]);
  useEffect(() => () => recorder.current?.cancel(), []);
  useLayoutEffect(() => { const el = area.current; if (el) { el.style.height = '0'; el.style.height = `${Math.min(140, el.scrollHeight + 2)}px`; } }, [text, rec]);
  const submit = () => { const body = text.trim(); if (!body) return; if (!editing) drafts.delete(chat); onText(body.slice(0, 4000)); setText(''); area.current?.focus(); };
  const start = () => run(async () => { recorder.current = await recordVoice((secs, level) => { setRec({ secs, level }); if (secs >= 300) finish(); }); setRec({ secs: 0, level: 0 }); });
  const finish = async () => { const r = recorder.current; if (!r) return; recorder.current = null; const sound = await r.finish(); setRec(null); if (sound.dur >= 0.6) onSound(sound); };
  const cancel = () => { recorder.current?.cancel(); recorder.current = null; setRec(null); };
  const paste = (e) => { const got = [...(e.clipboardData?.files || [])]; if (got.length && !textOnly) { e.preventDefault(); onFiles(got); } };
  return (
    <div className="shrink-0 border-t border-ink/[0.09] px-2 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}>
      {editing && <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-ink/[0.06] ps-3 text-[13px] font-bold text-primary"><Pencil size={16} /><span className="flex-1">{L('تعديل الرسالة', 'Editing the message')}</span><button type="button" onClick={onDropEdit} aria-label={L('إلغاء التعديل', 'Cancel editing')} className={iconBtn}><X size={17} /></button></div>}
      {reply && (
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="mb-2 flex items-center gap-2 rounded-xl bg-ink/[0.06] ps-3">
          <div className="min-w-0 flex-1 py-1.5 text-[12.5px]"><b className="block text-primary">{replyName}</b><span dir="auto" className="block truncate text-start text-muted-foreground">{quoteText(reply, L)}</span></div>
          <button type="button" onClick={onDropReply} aria-label={L('إلغاء الرد', 'Cancel reply')} className={iconBtn}><X size={17} /></button>
        </motion.div>
      )}
      {rec ? (
        <div className="flex items-center gap-2">
          <button type="button" onClick={cancel} aria-label={L('إلغاء التسجيل', 'Cancel recording')} className={iconBtn}><Trash2 size={19} /></button>
          <div className="flex h-11 flex-1 items-center gap-3 rounded-full bg-ink/[0.07] px-4">
            <span className="h-3 w-3 rounded-full bg-primary transition-transform duration-75" style={{ transform: `scale(${1 + Math.min(1.4, rec.level * 6)})` }} />
            <span className="text-[14px] font-bold tabular-nums">{clock(rec.secs)}</span>
            <span className="truncate text-[13px] text-muted-foreground">{L('يسجل الآن', 'Recording')}</span>
          </div>
          <button type="button" onClick={finish} aria-label={L('إرسال التسجيل', 'Send recording')} className={`${iconBtn} !bg-primary !text-primary-foreground`}><Send size={18} className="rtl:-scale-x-100" /></button>
        </div>
      ) : (
        <div className="flex items-end gap-1">
          {!textOnly && !editing && <>
            <input ref={files} type="file" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
            <button type="button" onClick={() => files.current.click()} aria-label={L('إرفاق صورة أو مقطع أو ملف', 'Attach a photo, clip or file')} className={iconBtn}><Paperclip size={20} /></button>
            {onWatch && !text && <button type="button" onClick={onWatch} aria-label={L('المشاهدة معا', 'Watch together')} title={L('المشاهدة معا', 'Watch together')} className={iconBtn}><MonitorPlay size={20} /></button>}
          </>}
          <textarea id="chat-compose" ref={area} rows={1} value={text} dir="auto" maxLength={4000} onPaste={paste} onChange={(e) => { setText(e.target.value); onType(); }} onKeyDown={enterToSend(submit)}
            placeholder={L('اكتب رسالة', 'Message')} aria-label={L('اكتب رسالة', 'Message')} className={`${field} resize-none !rounded-[22px] py-[9px] leading-6`} />
          {text.trim() || textOnly || editing
            ? <button type="button" onClick={submit} onPointerDown={(e) => e.preventDefault()} disabled={!text.trim()} aria-label={L('إرسال', 'Send')} className={`${iconBtn} chat-react !bg-primary !text-primary-foreground`}>{editing ? <Check size={20} /> : <Send size={18} className="rtl:-scale-x-100" />}</button>
            : <button type="button" onClick={start} disabled={busy} aria-label={L('تسجيل رسالة صوتية', 'Record a voice message')} className={`${iconBtn} bg-ink/[0.07]`}><Mic size={20} /></button>}
        </div>
      )}
    </div>
  );
}
