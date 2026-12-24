import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { at } from '@/lib/social/base';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Ban, Check, CheckCheck, Clock, Copy, Download, FileText, Flag, Mic, MoreHorizontal, MoreVertical, Paperclip, Phone, PhoneMissed,
  LogOut, Reply, RotateCcw, Send, Timer, Trash2, Users, Video, X,
} from 'lucide-react';
import * as api from '@/lib/social/api';
import { on, useLive } from '@/lib/social/live';
import { useMine } from '@/lib/social/me';
import { startCall, useCall } from '@/lib/social/call';
import { recordVoice, sendFile, sendVoice } from '@/lib/social/media';
import { clock, errorText, fileSize, layoutMessages, linkParts, mergeMessages } from '@/lib/social/format';
import { enterToSend } from '@/lib/enterToSend';
import { copyText } from '@/lib/clipboard';
import VoiceNote from './VoiceNote';
import { loadChats, useChats } from './Chats';
import GroupSheet from './GroupSheet';
import WorkCard from './WorkCard';
import { ActionSheet, Avatar, Busy, Clip, Empty, Failed, Photo, ReportSheet, Sheet, Viewer, field, iconBtn, plain, say, solid, useFile, useText, useTry } from './ui';

const cache = new Map(); // chat id -> messages, so a chat opens at once the second time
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
  const [menu, setMenu] = useState(null); // 'chat' or a message
  const [timer, setTimer] = useState(false);
  const [reporting, setReporting] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [people, setPeople] = useState(null); // of a group, by id
  const [group, setGroup] = useState(false);
  const [run] = useTry();
  const line = useRef(null);
  const typed = useRef(0);
  const call = useCall();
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
    if (m.sender_id !== myId) { setTyping(false); read(); }
  });
  useLive('unsent', (u) => { if (u.chat_id === id) set((now) => now.map((m) => (m.id === u.id ? { ...m, body: null, media: null, deleted_at: 'now' } : m))); });
  useLive('read', (r) => { if (r.chat_id === id) setReadAt(r.at); });
  useLive('chat', (c) => { if (c.chat_id === id) { if (c.action === 'delete' || c.action === 'leave') { forgetOne(id); navigate(at(), { replace: true }); } else { loadChats().catch(() => {}); if (c.action === 'members') loadPeople(); } } });
  const isGroup = !!chat?.group;
  const loadPeople = useCallback(() => { if (isGroup) api.groupMembers(id).then((rows) => setPeople(new Map(rows.map((p) => [p.user_id, p]))), () => {}); }, [id, isGroup]);
  useEffect(loadPeople, [loadPeople]);

  // Typing and "in the chat now" live on the pair's own channel.
  const writable = !!chat && !chat.blocked;
  const inCall = call.phase !== 'idle' && call.chat === id;
  useEffect(() => {
    if (!writable || !myId || inCall) return undefined;
    const ch = api.channel(`chat:${id}`, { presence: { key: myId } });
    let quiet;
    ch.on('broadcast', { event: 'typing' }, ({ payload }) => { setTyping(payload?.by || true); clearTimeout(quiet); quiet = setTimeout(() => setTyping(false), 3500); });
    ch.on('presence', { event: 'sync' }, () => setHere(Object.keys(ch.presenceState()).some((k) => k !== myId)));
    ch.subscribe((s) => { if (s === 'SUBSCRIBED' && me?.settings?.show_online !== false) ch.track({}); });
    line.current = ch;
    return () => { clearTimeout(quiet); line.current = null; setHere(false); api.dropChannel(ch); };
  }, [id, writable, myId, inCall, me?.settings?.show_online]);
  const onType = () => {
    if (Date.now() - typed.current < 2000 || chat?.status !== 'open') return;
    typed.current = Date.now();
    line.current?.send({ type: 'broadcast', event: 'typing', payload: { by: myId } });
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
        const saved = await api.send(row);
        set((now) => mergeMessages(now, [saved]));
        loadChats().catch(() => {});
      } catch (e) {
        say(errorText(e, L.lang));
        const over = /request_wait|not_allowed|too_big|bad_|no_room/.test(e.message);
        set((now) => (over ? now.filter((x) => x.id !== row.id) : now.map((x) => (x.id === row.id ? { ...row, local: 'failed', retry: () => attempt(row) } : x))));
      }
    };
    await attempt(m);
  }, [id, myId, set, L.lang]);
  const sendText = (body) => { push({ kind: 'text', body, reply_to: reply?.id || null }); setReply(null); };
  const sendFiles = (files) => {
    [...files].slice(0, 10).forEach((file) => {
      const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'file';
      push({ kind, media: { name: file.name, size: file.size }, reply_to: null }, (p) => sendFile(file, `chat/${id}/${myId}`, { onProgress: p }));
    });
  };
  const sendSound = (sound) => push({ kind: 'audio', media: { dur: sound.dur, bars: sound.bars } }, () => sendVoice(sound, `chat/${id}/${myId}`));

  const box = useRef(null);
  const loadingOlder = useRef(false);
  const onScroll = async () => {
    const el = box.current;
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
  const msg = menu && menu !== 'chat' ? menu : null;

  return (
    <div className="social-chat flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1 border-b border-white/[0.09] px-1.5 py-1.5">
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

      <div ref={box} onScroll={onScroll} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-3 py-3">
        {rows.map(({ m, newDay, joined }) => (
          <div key={m.id} className={newDay ? '' : joined ? 'mt-[3px]' : 'mt-2.5'}>
            {newDay && <p className="py-4 text-center text-[12px] font-bold text-muted-foreground">{dayName(m.created_at, L)}</p>}
            <Bubble m={m} mine={m.sender_id === myId} quoted={m.reply_to ? byId.get(m.reply_to) || {} : null} myId={myId} other={other} people={isGroup ? people : null} joined={joined} L={L} onMenu={() => setMenu(m)} onPhoto={setPhoto} onCall={chat.friend ? start : null} />
            {lastRead === m.id && <p className="mt-0.5 flex justify-end gap-1 pe-1 text-[11.5px] text-muted-foreground"><CheckCheck size={14} className="text-primary" />{L('قُرئت', 'Read')}</p>}
          </div>
        ))}
        {!older && chat.ttl_hours && <p className="pb-2 text-center text-[12px] text-muted-foreground">{L('الرسائل هنا تختفي بعد مدة', 'Messages here disappear after a while')}</p>}
        {!rows.length && <Empty title={isGroup ? L('المجموعة جاهزة', 'The group is ready') : L(`ابدأ الكلام مع ${other.display_name}`, `Say hello to ${other.display_name}`)} note={waiting ? L('تصله رسالة واحدة كطلب، وتكملان بعد أن يقبل.', 'They get one message as a request. You can go on once they accept.') : ''} />}
      </div>

      {chat.blocked ? <p className="border-t border-white/[0.09] px-4 py-5 text-center text-[13.5px] text-muted-foreground">{L('المراسلة متوقفة بينكما', 'You cannot message each other')}</p>
        : waiting && !chat.mine ? (
          <div className="border-t border-white/[0.09] px-4 py-3">
            <p className="mb-3 text-center text-[13.5px] text-muted-foreground">{L(`${other.display_name} يريد مراسلتك. لن يعرف أنك رأيت الرسالة قبل أن تقبل.`, `${other.display_name} wants to message you. They will not know you saw this until you accept.`)}</p>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className={solid} onClick={() => act('accept')}>{L('قبول', 'Accept')}</button>
              <button type="button" className={plain} onClick={() => setConfirm(true)}>{L('حذف', 'Delete')}</button>
              <button type="button" className={`${plain} text-[#ff8c9b]`} onClick={() => run(async () => { await api.block(myId, other.user_id); await loadChats(); })}>{L('حظر', 'Block')}</button>
            </div>
          </div>
        ) : waiting && messages.length ? <p className="border-t border-white/[0.09] px-4 py-5 text-center text-[13.5px] text-muted-foreground">{L('أُرسل طلبك. تكملان بعد أن يقبل.', 'Your request was sent. You can go on once they accept.')}</p>
        : <Composer key={id} chat={id} textOnly={waiting} reply={reply} replyName={reply?.sender_id === myId ? L('رسالتك', 'your message') : isGroup ? people?.get(reply?.sender_id)?.display_name : other.display_name} onDropReply={() => setReply(null)} onType={onType} onText={sendText} onFiles={sendFiles} onSound={sendSound} />}

      <ActionSheet open={menu === 'chat'} onClose={() => setMenu(null)} title={other.display_name} actions={[
        isGroup && { Icon: Users, label: L('الأعضاء', 'Members'), run: () => setGroup(true) },
        chat.status === 'open' && (!isGroup || chat.mine) && { Icon: Timer, label: L('الرسائل المختفية', 'Disappearing messages'), run: () => setTimer(true) },
        !isGroup && { Icon: Flag, label: L('إبلاغ عن الحساب', 'Report account'), run: () => setReporting({ kind: 'user', target: other.user_id }) },
        isGroup && { Icon: LogOut, label: L('مغادرة المجموعة', 'Leave group'), danger: true, run: () => run(async () => { await api.setChat(id, 'leave'); forgetOne(id); navigate(at(), { replace: true }); await loadChats(); }) },
        !isGroup && !chat.blocked && { Icon: Ban, label: L('حظر', 'Block'), danger: true, run: () => run(async () => { await api.block(myId, other.user_id); await loadChats(); say(L('حُظر الحساب', 'Account blocked')); }) },
        (!isGroup || chat.mine) && { Icon: Trash2, label: isGroup ? L('حذف المجموعة عند الجميع', 'Delete group for everyone') : L('حذف المحادثة عند الطرفين', 'Delete chat for both'), danger: true, run: () => setConfirm(true) },
      ]} />
      <ActionSheet open={!!msg} onClose={() => setMenu(null)} title={L('الرسالة', 'Message')} actions={msg ? [
        chat.status === 'open' && !chat.blocked && { Icon: Reply, label: L('رد', 'Reply'), run: () => { setReply(msg); setTimeout(() => document.getElementById('social-compose')?.focus(), 60); } },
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
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days <= 0) return L('اليوم', 'Today');
  if (days === 1) return L('أمس', 'Yesterday');
  return d.toLocaleDateString(L.lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', { weekday: days < 7 ? 'long' : undefined, day: 'numeric', month: 'long' });
}
const quoteText = (m, L) => (m.deleted_at || !m.kind ? L('رسالة غير متاحة', 'Message not available') : m.body || { image: L('صورة', 'Photo'), video: L('مقطع', 'Clip'), audio: L('رسالة صوتية', 'Voice message'), file: m.media?.name || L('ملف', 'File'), post: L('منشور', 'Post'), work: m.media?.title }[m.kind] || '');

function Bubble({ m, mine, quoted, myId, other, people, joined, L, onMenu, onPhoto, onCall }) {
  const time = new Date(m.created_at).toLocaleTimeString(L.lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
  if (m.kind === 'call') {
    const done = m.media?.status === 'ended';
    const text = done ? L(`مكالمة ${m.media.kind === 'video' ? 'فيديو' : 'صوتية'}، ${clock(m.media.secs)}`, `${m.media.kind === 'video' ? 'Video' : 'Voice'} call, ${clock(m.media.secs)}`)
      : mine ? L('لم يُجب', 'No answer') : L('مكالمة فائتة', 'Missed call');
    const Icon = done ? (m.media.kind === 'video' ? Video : Phone) : PhoneMissed;
    return (
      <div className="my-1 flex justify-center">
        <button type="button" disabled={!onCall} onClick={() => onCall(m.media.kind)} className="flex min-h-10 items-center gap-2 rounded-full bg-white/[0.06] px-4 text-[12.5px] font-bold text-white/80"><Icon size={15} className={done ? '' : 'text-[#ff8c9b]'} />{text}<span className="font-normal text-muted-foreground">{time}</span></button>
      </div>
    );
  }
  const gone = !!m.deleted_at;
  const nameOf = (who) => (people ? people.get(who)?.display_name || L('عضو سابق', 'Former member') : other.display_name);
  const visual = !gone && ['image', 'video'].includes(m.kind) && m.media?.path;
  return (
    <div className={`group flex items-center gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
      {mine && !m.local && !gone && <More onClick={onMenu} L={L} />}
      <div className={`social-bubble ${mine ? 'is-mine' : ''} ${joined ? 'is-joined' : ''} ${gone ? 'is-gone' : ''} ${visual ? 'is-visual' : ''}`}>
        {people && !mine && !joined && <b dir="auto" className={`block text-start text-[12.5px] text-primary ${visual ? 'px-2 pt-1' : ''}`}>{nameOf(m.sender_id)}</b>}
        {quoted && !gone && (
          <div className="social-quote">
            <b>{quoted.sender_id === myId ? L('أنت', 'You') : quoted.sender_id ? nameOf(quoted.sender_id) : ''}</b>
            <span dir="auto" className="line-clamp-2">{quoteText(quoted, L)}</span>
          </div>
        )}
        {gone ? <span className="italic">{L('رسالة محذوفة', 'Deleted message')}</span>
          : m.local && m.prepare ? <Sending m={m} L={L} />
          : m.kind === 'image' ? <Photo item={m.media} onClick={onPhoto} alt={L('صورة، اضغط للتكبير', 'Photo, press to enlarge')} className="social-media" />
          : m.kind === 'video' ? <Clip item={m.media} className="social-media" />
          : m.kind === 'audio' ? <VoiceNote item={m.media} mine={mine} />
          : m.kind === 'file' ? <FileCard item={m.media} L={L} />
          : m.kind === 'work' ? <WorkCard work={m.media} />
          : m.kind === 'post' ? <SharedPost id={m.media?.post_id} L={L} />
          : <p dir="auto" className="selectable whitespace-pre-wrap break-words">{linkParts(m.body).map((p, i) => (p.href ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">{p.href}</a> : p.text))}</p>}
        <span className="social-time">
          {m.expires_at && <Timer size={11} />}
          <time>{time}</time>
          {mine && !gone && (m.local === 'sending' ? <Clock size={12} /> : !m.local && <Check size={13} />)}
        </span>
      </div>
      {!mine && !gone && <More onClick={onMenu} L={L} />}
      {m.local === 'failed' && <button type="button" onClick={m.retry} aria-label={L('لم تُرسل، أعد المحاولة', 'Not sent, try again')} className="grid h-11 w-11 place-items-center text-[#ff8c9b]"><RotateCcw size={18} /></button>}
    </div>
  );
}
const More = ({ onClick, L }) => <button type="button" onClick={onClick} aria-label={L('خيارات الرسالة', 'Message options')} className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-white/45 hover:text-white group-hover:text-white/80"><MoreHorizontal size={17} /></button>;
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
      <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-[14px] font-bold">{item.name}</span><span className="block text-[12px] opacity-75">{fileSize(item.size)}</span></span>
      <Download size={18} className="shrink-0" aria-label={L('تنزيل', 'Download')} />
    </button>
  );
}
function SharedPost({ id, L }) {
  const [post, setPost] = useState(undefined);
  useEffect(() => { let live = true; api.feed({ post: id, scope: 'explore' }).then((r) => live && setPost(r[0] || null), () => live && setPost(null)); return () => { live = false; }; }, [id]);
  const cover = post?.media?.[0];
  const [url] = useFile(cover?.poster || (cover?.type === 'image' ? cover.path : null));
  if (post === undefined) return <span className="block h-16 w-52" />;
  if (!post) return <span className="italic">{L('منشور غير متاح لك', 'This post is not available to you')}</span>;
  return (
    <Link to={at(`/post/${id}`)} className="flex w-[230px] items-center gap-3 py-1">
      {url && <img src={url} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover" />}
      <span className="min-w-0"><b className="block truncate" dir="auto">{post.author.display_name}</b><span dir="auto" className="line-clamp-2 text-[13px] opacity-85">{post.body || (post.kind === 'reel' ? L('ريلز', 'Reel') : L('منشور', 'Post'))}</span></span>
    </Link>
  );
}

const drafts = new Map();
function Composer({ chat, textOnly, reply, replyName, onDropReply, onType, onText, onFiles, onSound }) {
  const L = useText();
  const [text, setText] = useState(() => drafts.get(chat) || '');
  const [rec, setRec] = useState(null); // { secs, level }
  const recorder = useRef(null);
  const area = useRef(null);
  const files = useRef(null);
  const [run, busy] = useTry();
  useEffect(() => { drafts.set(chat, text); }, [chat, text]);
  useEffect(() => () => recorder.current?.cancel(), []);
  useLayoutEffect(() => { const el = area.current; if (el) { el.style.height = '0'; el.style.height = `${Math.min(140, el.scrollHeight + 2)}px`; } }, [text, rec]);
  const submit = () => { const body = text.trim(); if (!body) return; drafts.delete(chat); onText(body.slice(0, 4000)); setText(''); area.current?.focus(); };
  const start = () => run(async () => { recorder.current = await recordVoice((secs, level) => { setRec({ secs, level }); if (secs >= 300) finish(); }); setRec({ secs: 0, level: 0 }); });
  const finish = async () => { const r = recorder.current; if (!r) return; recorder.current = null; const sound = await r.finish(); setRec(null); if (sound.dur >= 0.6) onSound(sound); };
  const cancel = () => { recorder.current?.cancel(); recorder.current = null; setRec(null); };
  const paste = (e) => { const got = [...(e.clipboardData?.files || [])]; if (got.length && !textOnly) { e.preventDefault(); onFiles(got); } };
  return (
    <div className="shrink-0 border-t border-white/[0.09] px-2 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}>
      {reply && (
        <div className="mb-2 flex items-center gap-2 rounded-xl bg-white/[0.06] ps-3">
          <div className="min-w-0 flex-1 py-1.5 text-[12.5px]"><b className="block text-primary">{replyName}</b><span dir="auto" className="block truncate text-start text-muted-foreground">{quoteText(reply, L)}</span></div>
          <button type="button" onClick={onDropReply} aria-label={L('إلغاء الرد', 'Cancel reply')} className={iconBtn}><X size={17} /></button>
        </div>
      )}
      {rec ? (
        <div className="flex items-center gap-2">
          <button type="button" onClick={cancel} aria-label={L('إلغاء التسجيل', 'Cancel recording')} className={iconBtn}><Trash2 size={19} /></button>
          <div className="flex h-11 flex-1 items-center gap-3 rounded-full bg-white/[0.07] px-4">
            <span className="h-3 w-3 rounded-full bg-primary transition-transform duration-75" style={{ transform: `scale(${1 + Math.min(1.4, rec.level * 6)})` }} />
            <span className="text-[14px] font-bold tabular-nums">{clock(rec.secs)}</span>
            <span className="truncate text-[13px] text-muted-foreground">{L('يسجل الآن', 'Recording')}</span>
          </div>
          <button type="button" onClick={finish} aria-label={L('إرسال التسجيل', 'Send recording')} className={`${iconBtn} !bg-primary !text-primary-foreground`}><Send size={18} className="rtl:-scale-x-100" /></button>
        </div>
      ) : (
        <div className="flex items-end gap-1">
          {!textOnly && <>
            <input ref={files} type="file" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
            <button type="button" onClick={() => files.current.click()} aria-label={L('إرفاق صورة أو مقطع أو ملف', 'Attach a photo, clip or file')} className={iconBtn}><Paperclip size={20} /></button>
          </>}
          <textarea id="social-compose" ref={area} rows={1} value={text} dir="auto" maxLength={4000} onPaste={paste} onChange={(e) => { setText(e.target.value); onType(); }} onKeyDown={enterToSend(submit)}
            placeholder={L('اكتب رسالة', 'Message')} aria-label={L('اكتب رسالة', 'Message')} className={`${field} resize-none !rounded-[22px] py-[9px] leading-6`} />
          {text.trim() || textOnly
            ? <button type="button" onClick={submit} onPointerDown={(e) => e.preventDefault()} disabled={!text.trim()} aria-label={L('إرسال', 'Send')} className={`${iconBtn} !bg-primary !text-primary-foreground`}><Send size={18} className="rtl:-scale-x-100" /></button>
            : <button type="button" onClick={start} disabled={busy} aria-label={L('تسجيل رسالة صوتية', 'Record a voice message')} className={`${iconBtn} bg-white/[0.07]`}><Mic size={20} /></button>}
        </div>
      )}
    </div>
  );
}
