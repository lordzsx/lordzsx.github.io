import { addGif } from './GifPick';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { at } from '@/lib/chat/base';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown, ArrowRight, Ban, Bell, BellOff, Check, Clock, Copy, Flag, Forward, ListChecks, LogOut, MonitorPlay, MoreVertical, Palette, Pencil, Phone, Pin, PinOff, Reply, Search, Timer, Trash2, Upload, Users, Video, X,
  ImagePlus, Star } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { readStars, toggleStar } from '@/lib/chat/stars';
import { on, useLive } from '@/lib/chat/live';
import { useMine } from '@/lib/chat/me';
import { startCall } from '@/lib/chat/call';
import { MAX_BYTES, forward, sendFile, sendVoice } from '@/lib/chat/media';
import { listenFiles, offerFile } from '@/lib/chat/direct';
import { togglePin, toggleQuiet, useLook, usePins, useQuiet } from '@/lib/chat/extras';
import { readInvite } from '@/lib/chat/partySync';
import { firstUnread, layoutDays } from '@/lib/chat/rich';
import { openRoom } from '@/lib/chat/room';
import { errorText, mergeMessages } from '@/lib/chat/format';
import { copyText } from '@/lib/clipboard';
import { useBackClose } from '@/hooks/useBackClose';
import Bubble from './Bubble';
import { loadChats, useChats } from './Chats';
import Composer from './Composer';
import FindBar from './FindBar';
import Gallery from './Gallery';
import GroupSheet from './GroupSheet';
import Info from './Info';
import LookSheet from './LookSheet';
import MessageMenu from './MessageMenu';
import PickChat from './PickChat';
import Transfers from './Transfers';
import Tray, { MOST } from './Tray';
import WatchPick from './WatchPick';
import WorkPick from './WorkPick';
import { WatchingBar, useWatching } from './Watching';
import { ActionSheet, Avatar, Busy, Empty, Failed, ReportSheet, Sheet, iconBtn, plain, say, solid, useText, useTry } from './ui';

const cache = new Map(); // chat id -> messages, so a chat opens at once the second time
const NONE = {}; // a quoted message that is not loaded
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
  const [menu, setMenu] = useState(null); // 'chat' or { m, all, box, bubble }
  const [timer, setTimer] = useState(false);
  const [reporting, setReporting] = useState(null);
  const [photo, setPhoto] = useState(null); // { at, items }
  const [info, setInfo] = useState(false);
  const [looking, setLooking] = useState(false);
  const [finding, setFinding] = useState(false);
  const [tray, setTray] = useState(null); // files about to go
  const [over, setOver] = useState(false); // files held above the chat
  const [work, setWork] = useState(false);
  const [picked, setPicked] = useState(null); // ids while choosing several, else null
  const [starred, setStarred] = useState(null); // the list, while it is open
  const [passing, setPassing] = useState(null); // messages to send on
  const [newFrom, setNewFrom] = useState(null); // where the unread ones start
  const look = useLook();
  const pinned = usePins().includes(id);
  const quiet = useQuiet().includes(id);
  const { state: asked } = useLocation();
  const [confirm, setConfirm] = useState(false);
  const [people, setPeople] = useState(null); // of a group, by id
  const [group, setGroup] = useState(false);
  const [run] = useTry();
  const [room, setRoom] = useState(null);
  const [watch, setWatch] = useState(false);
  const watching = useWatching(room);
  const typed = useRef(0);
  const met = useRef(false);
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
      if (!met.current) { met.current = true; setNewFrom(firstUnread(rows, myId, all.find((c) => c.id === id).unread)); }
      set((now) => mergeMessages(now.filter((m) => m.local || (rows.length && m.created_at < rows[0].created_at)), rows));
      read();
    } catch { setFailed(true); }
  }, [id, set, read, myId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (chat) setReadAt((r) => (r && r > (chat.other_read || '') ? r : chat.other_read)); }, [chat]);
  useEffect(() => {
    const f = () => read();
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [read]);

  // Back on the network: read what was missed and send what could not go.
  const again = useRef(null);
  again.current = () => { load(); (messages || []).forEach((m) => { if (m.local === 'failed') m.retry(); }); };
  useLive('resync', () => again.current());
  useEffect(() => { const f = () => again.current(); window.addEventListener('online', f); return () => window.removeEventListener('online', f); }, []);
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
  const push = useCallback(async (draft, prepare, after) => {
    const m = { id: crypto.randomUUID(), chat_id: id, sender_id: myId, created_at: new Date().toISOString(), ...draft, local: 'sending', prepare };
    set((now) => mergeMessages(now, [m]));
    const attempt = async (row) => {
      set((now) => now.map((x) => (x.id === row.id ? { ...x, local: 'sending' } : x)));
      try {
        const media = prepare && !row.media?.path ? await prepare((p) => set((now) => now.map((x) => (x.id === row.id ? { ...x, progress: p } : x)))) : row.media;
        const kind = prepare ? media.type : row.kind;
        row = { ...row, media, kind };
        const { origin: _file, preview: _seen, ...plainRow } = row;
        await after; // files chosen together arrive in their order
        const saved = await api.send(plainRow);
        set((now) => mergeMessages(now, [saved]));
        if (m.preview) setTimeout(() => URL.revokeObjectURL(m.preview), 4000);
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
  const chooseFiles = (files) => setTray((now) => [...(now || []), ...files].slice(0, MOST));
  const sendFiles = (files, words = '') => {
    toEnd();
    const answered = reply?.id || null; setReply(null);
    let line = Promise.resolve();
    files.forEach((file, i) => {
      // Too big for the server: straight to the other device, if they are here.
      if (file.size > MAX_BYTES && !file.type.startsWith('image/') && !file.type.startsWith('video/')) { sendDirect(file); return; }
      const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'file';
      line = push({ kind, body: i || kind === 'file' ? null : words || null, media: { name: file.name, size: file.size }, preview: kind === 'image' ? URL.createObjectURL(file) : undefined, reply_to: i ? null : answered, origin: file }, (p) => sendFile(file, `chat/${id}/${myId}`, { onProgress: p }), line);
    });
    if (words && files[0] && !/^(image|video)\//.test(files[0].type)) push({ kind: 'text', body: words, reply_to: null });
  };
  const sendDirect = (file) => {
    if (isGroup || !here) { say(errorText('too_big', L.lang)); return; }
    try { offerFile(id, myId, file); } catch (e) { say(errorText(e, L.lang)); }
  };
  const sendSound = (sound) => { toEnd(); push({ kind: 'audio', media: { dur: sound.dur, bars: sound.bars }, reply_to: reply?.id || null }, () => sendVoice(sound, `chat/${id}/${myId}`)); setReply(null); };
  const sendWork = (media) => { toEnd(); push({ kind: 'work', media, reply_to: null }); };

  const box = useRef(null);
  const loadingOlder = useRef(false);
  const toEnd = () => box.current?.scrollTo({ top: 0, behavior: 'smooth' });
  /** Go to a message and light it up, reading back as far as it takes. */
  const jump = async (target, at) => {
    const light = () => {
      const el = document.getElementById(`m-${target}`);
      if (!el) return false;
      el.scrollIntoView({ block: 'center', behavior: Math.abs(el.getBoundingClientRect().top) > 4000 ? 'auto' : 'smooth' });
      el.classList.remove('chat-found'); void el.offsetWidth; el.classList.add('chat-found');
      return true;
    };
    if (light()) return;
    const lost = () => say(L('لم تعد هذه الرسالة موجودة', 'That message is gone'));
    if (loadingOlder.current) return;
    loadingOlder.current = true;
    try {
      const when = at || await api.messageTime(target);
      if (!when) { lost(); return; }
      let all = cache.get(id) || [];
      let from = all[0]?.created_at;
      let end = false;
      for (let i = 0; i < 30 && !end && from && from > when; i += 1) {
        const rows = await api.messages(id, from, 200);
        end = rows.length < 200;
        if (rows.length) { all = mergeMessages(all, rows); from = rows[0].created_at; }
      }
      const got = all;
      setOlder(!end);
      set((now) => mergeMessages(got, now));
      setTimeout(() => { if (!light()) lost(); }, 80);
    } catch (e) { say(errorText(e, L.lang)); } finally { loadingOlder.current = false; }
  };
  const onScroll = async () => {
    const el = box.current;
    if (el) { const up = el.scrollTop < -240; setBelow((n) => (up ? n ?? 0 : null)); }
    if (!el || !older || loadingOlder.current || !messages?.length) return;
    if (el.scrollHeight - el.clientHeight + el.scrollTop > 400) return; // column-reverse counts down from 0
    loadingOlder.current = true;
    try { const rows = await api.messages(id, messages[0].created_at); setOlder(rows.length === 40); set((now) => mergeMessages(now, rows)); } catch { /* the next scroll retries */ } finally { loadingOlder.current = false; }
  };
  const days = useMemo(() => layoutDays(messages || []).reverse(), [messages]);
  const byId = useMemo(() => new Map((messages || []).map((m) => [m.id, m])), [messages]);
  const pictures = useMemo(() => (messages || []).filter((m) => m.kind === 'image' && !m.deleted_at && !m.local && m.media?.path), [messages]);
  // Bubbles keep one `act` for good; it always reaches what this render knows.
  const now = useRef(/** @type {any} */ ({}));
  const [act] = useState(() => Object.fromEntries(['menu', 'photo', 'react', 'answer', 'jump', 'call', 'pick'].map((k) => [k, (...all) => now.current[k]?.(...all)])));
  useBackClose(!!picked, () => setPicked(null));
  useBackClose(finding, () => setFinding(false));
  // Esc with nothing else open leaves the chat for the list.
  useEffect(() => {
    const key = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-zord-overlay], [role="dialog"]') || e.target.value) return;
      navigate(at(''));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [navigate]);
  // Start where the unread ones start, when they do not fit.
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (!newFrom || placed.current) return;
    placed.current = true;
    const mark = document.getElementById('chat-new-from');
    if (mark && box.current && mark.getBoundingClientRect().top < box.current.getBoundingClientRect().top) mark.scrollIntoView({ block: 'start' });
  }, [newFrom, days]);
  const ready = !!messages && !!chat;
  useEffect(() => { if (ready && asked?.message) { jump(asked.message, asked.at); navigate(window.location.pathname, { replace: true, state: null }); } }, [ready, asked?.message]);

  if (missing) return <Empty title={L('هذه المحادثة لم تعد موجودة', 'This chat is gone')}><Link to={at()} className={solid}>{L('كل المحادثات', 'All chats')}</Link></Empty>;
  if (failed && !messages) return <Failed onRetry={load} />;
  if (!chat || !messages) return <Busy className="h-full items-center" />;
  const other = chat.other;
  const waiting = chat.status === 'request';
  const start = (kind) => startCall(id, other, kind).catch((e) => say(errorText(e, L.lang)));
  const setTo = (action) => run(async () => { await api.setChat(id, action); await loadChats(); });
  const status = isGroup ? (typing && people?.get(typing) ? L(`${people.get(typing).display_name} يكتب…`, `${people.get(typing).display_name} is typing…`) : L(`الأعضاء: ${other.members}`, `${other.members} members`)) : typing ? L('يكتب…', 'typing…') : here ? L('هنا الآن', 'here now') : chat.online ? L('متصل', 'online') : `@${other.handle}`;
  const answer = (m) => { setEditing(null); setReply(m); setTimeout(() => document.getElementById('chat-compose')?.focus(), 60); };
  const canSend = chat.status === 'open' && !chat.blocked;
  const together = canSend && (isGroup || chat.friend);
  const nameOf = (who) => (who === myId ? L('أنت', 'You') : isGroup ? people?.get(who)?.display_name || L('عضو سابق', 'Former member') : other.display_name);
  const msg = menu && menu !== 'chat' ? menu.m : null;
  /** What a bubble needs to know, for the list and for the one held up. */
  const bubble = ({ all, joined, last }) => {
    const m = all[all.length - 1];
    const mine = m.sender_id === myId;
    const quoted = all[0].reply_to ? byId.get(all[0].reply_to) || NONE : null;
    return { all, mine, quoted, quotedName: quoted?.sender_id ? nameOf(quoted.sender_id) : '', myId, name: mine ? '' : nameOf(m.sender_id), group: isGroup, person: mine ? me : people?.get(m.sender_id), joined, last, fresh: m.created_at > opened, read: mine && !!readAt && m.created_at <= readAt, can: canSend, canCall: chat.friend && !chat.blocked, act, L };
  };
  const chosen = picked ? (messages || []).filter((m) => picked.includes(m.id)) : [];
  const canPass = (m) => !m.local && !m.deleted_at && !['call', 'post'].includes(m.kind) && !readInvite(m.body);
  const remove = (list) => run(async () => {
    for (const m of list) {
      await api.unsend(m.id);
      set((all) => all.map((x) => (x.id === m.id ? { ...x, body: null, media: null, deleted_at: 'now' } : x)));
      await api.removeFiles([m.media?.path, m.media?.poster]);
    }
  });
  const copy = (list) => copyText(list.map((m) => m.body).filter(Boolean).join('\n')).then((ok) => say(ok ? L('نُسخت', 'Copied') : L('تعذر النسخ', 'Could not copy')));
  now.current = {
    menu: (m, el, all = [m]) => { // `all` is a whole album
      const row = (el.closest('[data-row]') || el).getBoundingClientRect();
      const block = days.flatMap((d) => d.blocks).find((b) => b.all.includes(m));
      if (block) setMenu({ m, all, box: { left: row.left, width: row.width, top: el.getBoundingClientRect().top }, bubble: bubble({ all, joined: false, last: true }) });
    },
    photo: (m) => setPhoto({ at: m.id, items: pictures }), react, answer, jump, call: start,
    pick: (all) => setPicked((p) => { const ids = all.map((m) => m.id); return ids.every((x) => p.includes(x)) ? p.filter((x) => !ids.includes(x)) : [...new Set([...p, ...ids])].slice(0, 30); }),
  };
  const drop = canSend ? {
    onDragOver: (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); },
    onDrop: (e) => { setOver(false); if (e.dataTransfer.files.length) { e.preventDefault(); chooseFiles([...e.dataTransfer.files]); } },
  } : {};

  return (
    <div className="chat-room relative flex h-full min-h-0 flex-col" data-wall={look.wall} data-bubble={look.bubble} style={/** @type {any} */ ({ '--chat-size': `${look.size}px` })} {...drop}>
      {picked ? (
        <header className="chat-head">
          <button type="button" onClick={() => setPicked(null)} aria-label={L('إلغاء التحديد', 'Cancel selection')} className={iconBtn}><X size={21} /></button>
          <b aria-live="polite" className="flex-1 text-[15px]">{L(`المحدد: ${chosen.length}`, `${chosen.length} selected`)}</b>
          <button type="button" disabled={!chosen.some((m) => m.body)} onClick={() => { copy(chosen); setPicked(null); }} aria-label={L('نسخ', 'Copy')} className={iconBtn}><Copy size={19} /></button>
          <button type="button" disabled={!chosen.length || !chosen.every(canPass)} onClick={() => setPassing(chosen)} aria-label={L('إعادة إرسال', 'Forward')} className={iconBtn}><Forward size={20} className="rtl:-scale-x-100" /></button>
          <button type="button" disabled={!chosen.length || !chosen.every((m) => m.sender_id === myId)} onClick={() => { remove(chosen); setPicked(null); }} aria-label={L('حذف المحدد', 'Delete selected')} className={`${iconBtn} text-danger`}><Trash2 size={19} /></button>
        </header>
      ) : finding ? <FindBar chat={id} onShow={jump} onClose={() => setFinding(false)} /> : (
        <header className="chat-head">
          {!split && <button type="button" onClick={() => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(at(), { replace: true }))} aria-label={L('رجوع', 'Back')} className={iconBtn}><ArrowRight size={21} className="ltr:rotate-180" /></button>}
          <button type="button" onClick={() => setInfo(true)} aria-label={L(`عن المحادثة مع ${other.display_name}`, `About the chat with ${other.display_name}`)} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-1.5 py-1 text-start active:bg-ink/[0.06]">
            <Avatar person={other} size={42} online={!isGroup && (here || chat.online)} />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5"><b dir="auto" className="block truncate text-start text-[15.5px] font-black leading-tight">{other.display_name}</b>{quiet && <BellOff size={13} aria-label={L('مكتومة', 'Muted')} className="shrink-0 text-muted-foreground" />}</span>
              <span dir={isGroup || typing || here || chat.online ? undefined : 'ltr'} aria-live="polite" className={`block truncate text-start text-[12.5px] ${typing || here ? 'font-bold text-primary' : 'text-muted-foreground'}`}>{status}</span>
            </span>
          </button>
          {chat.friend && !chat.blocked && <>
            <button type="button" onClick={() => start('audio')} aria-label={L('اتصال صوتي', 'Voice call')} className={iconBtn}><Phone size={19} /></button>
            <button type="button" onClick={() => start('video')} aria-label={L('اتصال فيديو', 'Video call')} className={iconBtn}><Video size={21} /></button>
          </>}
          <button type="button" onClick={() => setMenu('chat')} aria-label={L('خيارات المحادثة', 'Chat options')} className={iconBtn}><MoreVertical size={19} /></button>
        </header>
      )}
      {writable && <WatchingBar chat={id} now={watching} />}

      <div ref={box} onScroll={onScroll} role="log" aria-label={L('الرسائل', 'Messages')} className="chat-log flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-2">
        <AnimatePresence initial={false}>{typing && <motion.div key="typing" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="shrink-0 overflow-hidden"><span aria-hidden="true" className="mt-2.5 flex items-end gap-1.5">{isGroup && people?.get(typing) && <Avatar person={people.get(typing)} size={28} />}<span className="chat-bubble text-muted-foreground"><span className="chat-dots"><i /><i /><i /></span></span></span></motion.div>}</AnimatePresence>
        {days.map(({ day, blocks }) => (
          <section key={day} className="chat-day">
            <p className="chat-date"><span className="chat-pill px-3.5 py-1">{dayName(blocks[0].all[0].created_at, L)}</span></p>
            {blocks.map((b) => (
              <div key={b.key} id={b.all.length > 1 ? undefined : `m-${b.key}`} data-row className={`rounded-xl ${b.joined ? 'mt-2' : 'mt-3.5'}`}>
                {b.all.some((m) => m.id === newFrom) && <p id="chat-new-from" className="chat-new-line"><span>{L('رسائل جديدة', 'New messages')}</span></p>}
                <Bubble {...bubble(b)} picking={!!picked} picked={!!picked && b.all.every((m) => picked.includes(m.id))} />
              </div>
            ))}
          </section>
        ))}
        {!older && chat.ttl_hours && <p className="py-3 text-center text-[12.5px] text-muted-foreground">{L('الرسائل هنا تختفي بعد مدة', 'Messages here disappear after a while')}</p>}
        {!days.length && (
          <div className="m-auto flex flex-col items-center px-6 text-center">
            <Avatar person={other} size={84} />
            <p className="mt-4 text-[18px] font-black">{isGroup ? L('المجموعة جاهزة', 'The group is ready') : L(`ابدأ الكلام مع ${other.display_name}`, `Say hello to ${other.display_name}`)}</p>
            {waiting ? <p className="mt-1 max-w-[34ch] text-[13.5px] leading-relaxed text-muted-foreground">{L('تصله رسالة واحدة كطلب، وتكملان بعد أن يقبل.', 'They get one message as a request. You can go on once they accept.')}</p>
              : canSend && <button type="button" onClick={() => sendText('👋')} aria-label={L('أرسل تحية', 'Send a wave')} className="mt-5 grid h-[76px] w-[76px] place-items-center rounded-full bg-ink/[0.07] text-[38px] active:scale-90">👋</button>}
          </div>
        )}
      </div>
      {over && <div className="pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-3xl border-2 border-dashed border-primary bg-black/80 text-center"><span className="flex flex-col items-center gap-3 text-[17px] font-black"><Upload size={34} className="text-primary" />{L('أفلت الملفات لإرسالها', 'Drop the files to send them')}</span></div>}

      <div className="relative z-[2] h-0"><AnimatePresence>{below !== null && (
        <motion.button key="down" type="button" onClick={toEnd} initial={{ scale: 0, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0, y: 20 }} transition={{ type: 'spring', stiffness: 480, damping: 30 }} aria-label={below ? L(`إلى الأحدث، الجديد: ${below}`, `To the newest, ${below} new`) : L('إلى الأحدث', 'To the newest')}
          className={`absolute bottom-3 end-3 z-[3] grid h-11 min-w-11 grid-flow-col place-items-center gap-1 rounded-full px-3 text-[13px] font-black tabular-nums shadow-lg ${below ? 'bg-primary text-primary-foreground' : 'bg-[#232125] text-foreground'}`}><ArrowDown size={19} />{below > 0 && below}</motion.button>)}</AnimatePresence></div>
      {writable && !isGroup && <Transfers chat={id} name={other.display_name} />}
      {chat.blocked ? <p className="chat-foot px-4 py-5 text-center text-[13.5px] text-muted-foreground">{L('المراسلة متوقفة بينكما', 'You cannot message each other')}</p>
        : waiting && !chat.mine ? (
          <div className="chat-foot px-4 py-3">
            <p className="mb-3 text-center text-[13.5px] text-muted-foreground">{L(`${other.display_name} يريد مراسلتك. لن يعرف أنك رأيت الرسالة قبل أن تقبل.`, `${other.display_name} wants to message you. They will not know you saw this until you accept.`)}</p>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className={solid} onClick={() => setTo('accept')}>{L('قبول', 'Accept')}</button>
              <button type="button" className={plain} onClick={() => setConfirm(true)}>{L('حذف', 'Delete')}</button>
              <button type="button" className={`${plain} text-danger`} onClick={() => run(async () => { await api.block(myId, other.user_id); await loadChats(); })}>{L('حظر', 'Block')}</button>
            </div>
          </div>
        ) : picked ? null
        : waiting && messages.length ? <p className="chat-foot px-4 py-5 text-center text-[13.5px] text-muted-foreground">{L('أُرسل طلبك. تكملان بعد أن يقبل.', 'Your request was sent. You can go on once they accept.')}</p>
        : <Composer key={editing ? `edit-${editing.id}` : id} chat={id} editing={editing} onDropEdit={() => setEditing(null)} textOnly={waiting} reply={reply} replyName={reply?.sender_id === myId ? L('رسالتك', 'your message') : isGroup ? people?.get(reply?.sender_id)?.display_name : other.display_name} onDropReply={() => setReply(null)} onType={onType} onText={sendText} onFiles={chooseFiles} onSend={(file) => sendFiles([file])} onSound={sendSound} onWork={() => setWork(true)} onWatch={together ? () => setWatch(true) : null} />}

      <ActionSheet open={menu === 'chat'} onClose={() => setMenu(null)} title={other.display_name} actions={[
        isGroup && { Icon: Users, label: L('الأعضاء', 'Members'), run: () => setGroup(true) },
        { Icon: Search, label: L('بحث في المحادثة', 'Search this chat'), run: () => setFinding(true) },
        together && { Icon: MonitorPlay, label: L('المشاهدة معا', 'Watch together'), run: () => setWatch(true) },
        { Icon: pinned ? PinOff : Pin, label: pinned ? L('إلغاء التثبيت', 'Unpin') : L('تثبيت في الأعلى', 'Pin to top'), run: () => togglePin(id) },
        { Icon: quiet ? Bell : BellOff, label: quiet ? L('إلغاء الكتم', 'Unmute') : L('كتم التنبيهات', 'Mute alerts'), run: () => toggleQuiet(id) },
        { Icon: Star, label: L('الرسائل المميزة', 'Starred messages'), run: () => setStarred(readStars(myId).filter((s) => s.chat === chat.id)) },
        { Icon: Palette, label: L('مظهر المحادثات', 'Chat look'), run: () => setLooking(true) },
        chat.status === 'open' && (!isGroup || chat.mine) && { Icon: Timer, label: L('الرسائل المختفية', 'Disappearing messages'), run: () => setTimer(true) },
        !isGroup && { Icon: Flag, label: L('إبلاغ عن الحساب', 'Report account'), run: () => setReporting({ kind: 'user', target: other.user_id }) },
        isGroup && { Icon: LogOut, label: L('مغادرة المجموعة', 'Leave group'), danger: true, run: () => run(async () => { await api.setChat(id, 'leave'); forgetOne(id); navigate(at(), { replace: true }); await loadChats(); }) },
        !isGroup && !chat.blocked && { Icon: Ban, label: L('حظر', 'Block'), danger: true, run: () => run(async () => { await api.block(myId, other.user_id); await loadChats(); say(L('حُظر الحساب', 'Account blocked')); }) },
        (!isGroup || chat.mine) && { Icon: Trash2, label: isGroup ? L('حذف المجموعة عند الجميع', 'Delete group for everyone') : L('حذف المحادثة عند الطرفين', 'Delete chat for both'), danger: true, run: () => setConfirm(true) },
      ]} />
      <MessageMenu what={msg ? menu : null} onClose={() => setMenu(null)} myId={myId} onReact={canSend ? react : null} actions={msg ? [
        canSend && { Icon: Reply, label: L('رد', 'Reply'), run: () => answer(msg) },
        msg.body && !readInvite(msg.body) && { Icon: Copy, label: L('نسخ', 'Copy'), run: () => copy([msg]) },
        msg.kind === 'image' && msg.media?.path && msg.media.w !== 511 && { Icon: ImagePlus, label: L('إضافة إلى صور GIF خاصتي', 'Add to my GIFs'), run: () => run(async () => { await addGif(await (await fetch(await api.fileUrl(msg.media.path))).blob(), msg.id); say(L('أضيف إلى محفوظاتك', 'Added to Saved')); }) },
        { Icon: Star, label: readStars(myId).some((s) => s.id === msg.id) ? L('إزالة النجمة', 'Unstar') : L('تمييز بنجمة', 'Star'), run: () => say(toggleStar(myId, msg) ? L('أضيفت للمميزة', 'Starred') : L('أزيلت النجمة', 'Unstarred')) },
        canPass(msg) && { Icon: Forward, label: L('إعادة إرسال', 'Forward'), run: () => setPassing(menu.all) },
        msg.sender_id === myId && msg.kind === 'text' && !readInvite(msg.body) && !chat.blocked && Date.now() - Date.parse(msg.created_at) < 3600000 && { Icon: Pencil, label: L('تعديل', 'Edit'), run: () => { setReply(null); setEditing(msg); } },
        { Icon: ListChecks, label: L('تحديد', 'Select'), run: () => setPicked(menu.all.map((x) => x.id)) },
        msg.sender_id !== myId && { Icon: Flag, label: L('إبلاغ', 'Report'), run: () => setReporting({ kind: 'message', target: msg.sender_id, item: msg.id }) },
        msg.sender_id === myId && { Icon: Trash2, label: isGroup ? L('حذف عند الجميع', 'Delete for everyone') : L('حذف عند الطرفين', 'Delete for both'), danger: true, run: () => remove(menu.all) },
      ] : []} />
      <Info open={info} chat={chat} onClose={() => setInfo(false)} onCall={chat.friend && !chat.blocked ? start : null} onFind={() => setFinding(true)} onWatch={together ? () => setWatch(true) : null} onLook={() => setLooking(true)} onMembers={() => setGroup(true)} onPhoto={(m, items) => setPhoto({ at: m.id, items })} onJump={jump} />
      <LookSheet open={looking} onClose={() => setLooking(false)} />
      <Tray files={tray} onChange={setTray} onSend={sendFiles} onClose={() => setTray(null)} />
      <WorkPick open={work} onClose={() => setWork(false)} onPick={sendWork} />
      <PickChat open={!!passing} layer="z-[86]" onClose={() => { setPassing(null); setPicked(null); }} title={L('إعادة إرسال إلى', 'Forward to')} act={L('إرسال', 'Send')} done={L('أُرسلت', 'Sent')} onPick={async (c) => { for (const m of passing) await forward(m, c.id, myId); }} />
      <ActionSheet open={timer} onClose={() => setTimer(false)} title={L('تختفي الرسائل الجديدة بعد', 'New messages disappear after')} actions={[['ttl_24', 24, L('24 ساعة', '24 hours')], ['ttl_168', 168, L('7 أيام', '7 days')], ['ttl_0', null, L('لا تختفي', 'Never')]].map(([a, h, label]) => ({ Icon: (chat.ttl_hours || null) === h ? Check : Clock, label, run: () => setTo(a) }))} />
      <Sheet open={!!starred} onClose={() => setStarred(null)} title={L('الرسائل المميزة', 'Starred messages')} tall>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
          {starred?.length ? starred.map((s) => <button key={s.id} type="button" onClick={() => { setStarred(null); now.current.jump(s.id); }} className="mb-2 block w-full rounded-2xl bg-ink/[0.06] p-3 text-start">
            <b className="block text-[12px] text-primary">{nameOf(s.who)}</b><span dir="auto" className="line-clamp-2 text-[14px]">{s.text || L('صورة أو مرفق', 'Picture or attachment')}</span></button>)
            : <p className="py-8 text-center text-[13.5px] text-muted-foreground">{L('اضغط مطولا على رسالة ثم اختر «تمييز بنجمة»', 'Long press a message, then choose Star')}</p>}
        </div>
      </Sheet>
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
      <Gallery at={photo?.at} items={photo?.items || []} nameOf={nameOf} onClose={() => setPhoto(null)} onForward={(m) => setPassing([m])} more={{ reply: canSend ? answer : null, react, show: (m) => now.current.jump(m.id), canDelete: (m) => m.sender_id === myId, remove: (m) => remove([m]) }} />
      {isGroup && <GroupSheet open={group} chat={chat} people={people} onClose={() => setGroup(false)} />}
    </div>
  );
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
