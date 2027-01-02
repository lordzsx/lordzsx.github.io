import { memo, useRef } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Check, CheckCheck, Clock, Download, FileText, MoreHorizontal, Paperclip, Phone, PhoneMissed, Reply, RotateCcw, Timer, Video } from 'lucide-react';
import { clock, fileSize, onlyEmoji } from '@/lib/chat/format';
import { readInvite } from '@/lib/chat/partySync';
import { plainText, textDir } from '@/lib/chat/rich';
import { saveAs } from './Gallery';
import Rich from './Rich';
import VoiceNote from './VoiceNote';
import { InviteCard } from './Watching';
import WorkCard from './WorkCard';
import { Avatar, Clip, Photo, useHold, useTry } from './ui';

export const timeOf = (at, L) => new Date(at).toLocaleTimeString(L.lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
/** What a message is, in a few words. */
export const quoteText = (m, L) => {
  if (m.deleted_at || !m.kind) return L('رسالة غير متاحة', 'Message not available');
  if (readInvite(m.body)) return L('دعوة للمشاهدة معا', 'Invitation to watch together');
  const what = { image: L('صورة', 'Photo'), video: L('مقطع', 'Clip'), audio: L('رسالة صوتية', 'Voice message'), file: m.media?.name || L('ملف', 'File'), work: m.media?.title }[m.kind] || '';
  return plainText(m.body) || what;
};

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

/** A call, in the middle of the page. */
function CallLine({ m, mine, L, onCall }) {
  const done = m.media?.status === 'ended';
  const video = m.media?.kind === 'video';
  const text = done ? L(`مكالمة ${video ? 'فيديو' : 'صوتية'}، ${clock(m.media.secs)}`, `${video ? 'Video' : 'Voice'} call, ${clock(m.media.secs)}`)
    : mine ? L('لم يُجب', 'No answer') : L('مكالمة فائتة', 'Missed call');
  const Icon = done ? (video ? Video : Phone) : PhoneMissed;
  return (
    <div className="my-1 flex justify-center">
      <button type="button" disabled={!onCall} onClick={() => onCall(m.media.kind)} aria-label={`${text}. ${L('اتصل', 'Call')}`} className="chat-pill flex min-h-10 items-center gap-2 px-4 text-[12.5px] font-bold"><Icon size={15} className={done ? '' : 'text-danger'} />{text}<span className="font-normal text-muted-foreground">{timeOf(m.created_at, L)}</span></button>
    </div>
  );
}

const Ticks = ({ m, read, L }) => (m.local === 'sending' ? <Clock size={12} aria-label={L('تُرسل', 'Sending')} /> : m.local ? null
  : read ? <CheckCheck size={15} aria-label={L('قُرئت', 'Read')} className="chat-seen" /> : <Check size={14} aria-label={L('أُرسلت', 'Sent')} />);
const Stamp = ({ m, mine, read, L }) => (
  <span className="chat-time" dir={L.dir}>
    {m.expires_at && <Timer size={11} aria-label={L('تختفي بعد مدة', 'Disappears after a while')} />}
    {m.edited_at && !m.deleted_at && <span>{L('عُدّلت', 'edited')}</span>}
    <time>{timeOf(m.created_at, L)}</time>
    {mine && !m.deleted_at && <Ticks m={m} read={read} L={L} />}
  </span>
);
function Faces({ m, myId, can, act, L }) {
  const all = Object.values(m.reactions || {});
  const kinds = [...new Set(all)];
  if (!kinds.length || m.deleted_at) return null;
  return <button type="button" disabled={!can} onClick={(e) => { e.stopPropagation(); act.react(m, m.reactions[myId] || kinds[0]); }} aria-label={L(`التفاعلات ${all.length}`, `${all.length} reactions`)} className={`chat-faces ${m.reactions[myId] ? 'is-mine' : ''}`}>{kinds.map((e) => <span key={e} className="chat-react">{e}</span>)}{all.length > 1 && <span className="ps-0.5 text-[11.5px] font-bold tabular-nums">{all.length}</span>}</button>;
}
/** A picture on its way: shown at once, with how much has gone. */
function Going({ m, L }) {
  const share = m.progress > 0 && m.progress < 1 ? m.progress : 0;
  if (m.kind === 'image' && m.preview) {
    return <span className="chat-media relative block overflow-hidden"><img src={m.preview} alt="" className="h-full max-h-[380px] w-full object-cover opacity-70" /><span className="absolute inset-0 m-auto h-9 w-9 animate-spin rounded-full border-[3px] border-white/35 border-t-white" /></span>;
  }
  return <span className="flex items-center gap-2.5 py-1"><Paperclip size={16} className="shrink-0" />{m.kind === 'audio' ? L('رسالة صوتية', 'Voice message') : <bdi className="max-w-[200px] truncate">{m.media?.name}</bdi>}{share > 0 && <span className="tabular-nums">{Math.round(share * 100)}%</span>}</span>;
}
function FileCard({ item, L }) {
  const [run, busy] = useTry();
  const kind = (/\.([a-z0-9]{1,5})$/i.exec(item.name || '')?.[1] || '').toUpperCase();
  return (
    <button type="button" onClick={() => run(() => saveAs(item.path, item.name || 'file'))} disabled={busy} className="flex w-[236px] max-w-full items-center gap-3 py-1 text-start">
      <span className="chat-tile grid h-11 w-11 shrink-0 place-items-center">{kind ? <span className="text-[10.5px] font-black" dir="ltr">{kind}</span> : <FileText size={21} />}</span>
      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-bold"><bdi>{item.name}</bdi></span><span className="block text-[12px] opacity-75"><bdi dir="ltr">{fileSize(item.size)}</bdi></span></span>
      <Download size={18} className="shrink-0 opacity-80" aria-label={L('تنزيل', 'Download')} />
    </button>
  );
}
/** Several pictures sent together. */
function Album({ all, act, picking, L, still }) {
  return (
    <span className="chat-album" data-n={all.length % 2 ? 'odd' : 'even'}>
      {all.map((m) => <Tile key={m.id} m={m} act={act} picking={picking} L={L} still={still} />)}
    </span>
  );
}
function Tile({ m, act, picking, L, still }) {
  const hold = useHold(still || picking || m.local ? null : (el) => act.menu(m, el));
  const faces = [...new Set(Object.values(m.reactions || {}))];
  return (
    <span id={still ? undefined : `m-${m.id}`} data-hold className="relative block" {...hold}>
      {m.local ? <Going m={m} L={L} /> : <Photo item={{ path: m.media.path }} onClick={() => act.photo(m)} alt={L('صورة، اضغط للتكبير', 'Photo, press to enlarge')} className="h-full w-full" />}
      {faces.length > 0 && <span className="absolute bottom-1.5 start-1.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[12px] leading-none">{faces.join('')}</span>}
    </span>
  );
}

/**
 * One message, or a run of pictures. `act` never changes, so a bubble draws
 * again only when something of its own did.
 */
/** Only to look at: no presses, no focus. */
export const FROZEN = /** @type {any} */ ({ inert: '' });
const same = (a, b) => Object.keys(b).every((k) => (k === 'all' ? a.all.length === b.all.length && a.all.every((m, i) => m === b.all[i]) : a[k] === b[k]));
export default memo(/** @param {any} props */ function Bubble({ all, mine, quoted, quotedName, myId, name, group, person, joined, last, fresh, read, can, canCall, picking, picked, act, L, still = false }) {
  const m = all[all.length - 1];
  const album = all.length > 1;
  const { body: text } = all[0]; // an album's words came with its first picture
  const gone = !!m.deleted_at;
  const settled = !m.local && !gone;
  const hold = useHold(still || picking || album || m.local ? null : (el) => act.menu(m, el));
  const holdAll = useHold(still || picking || !album || m.local ? null : (el) => act.menu(all[0], el.closest('.chat-bubble'), all));
  if (m.kind === 'call') return <CallLine m={m} mine={mine} L={L} onCall={canCall ? act.call : null} />;
  const invited = !gone && m.kind === 'text' ? readInvite(m.body) : null;
  const invite = invited?.chat === m.chat_id ? invited : null;
  const huge = !gone && m.kind === 'text' && !quoted && onlyEmoji(m.body);
  const visual = !gone && ['image', 'video'].includes(m.kind) && (m.media?.path || m.preview);
  const words = !gone && !invite && text && (m.kind === 'text' || visual);
  const card = !gone && !visual && (m.kind !== 'text' || invite);
  const faces = !gone && !album && Object.keys(m.reactions || {}).length > 0;
  const sticker = m.kind === 'image' && !gone && (m.media?.w === 511 && m.media?.h === 511 || m.media?.name?.startsWith('zsticker-'));
  const look = [sticker && 'is-sticker', 'chat-bubble', mine && 'is-mine', joined && 'is-joined', !last && 'is-followed', fresh && !still && 'chat-new', huge && 'is-huge', gone && 'is-gone', visual && 'is-visual', visual && words && 'has-words', card && 'is-card'].filter(Boolean).join(' ');
  const body = (
    <div className={`group flex items-end gap-1.5 ${mine ? 'justify-end' : 'justify-start'} ${faces ? 'pb-[18px]' : ''}`}>
      {group && !mine && (last ? <span className="mb-0.5"><Avatar person={person || { display_name: name }} size={28} /></span> : <span className="w-7 shrink-0" />)}
      {mine && settled && !picking && !still && <More onClick={(e) => act.menu(all[0], e.currentTarget.closest('.group').querySelector('.chat-bubble'), all)} L={L} />}
      <div {...(still ? {} : hold)} onDoubleClick={can && settled && !picking && !still ? () => act.react(m, '❤️') : undefined} className={look}>
        {!joined && !gone && !sticker && <span className="mb-1 flex min-w-0 items-center gap-1.5 rounded-full border border-current/15 bg-black/20 py-0.5 pe-2.5 ps-0.5"><Avatar person={person || { display_name: name }} size={18} /><bdi className="truncate text-[12px] font-bold">{person?.display_name || name}</bdi></span>}
        {quoted && !gone && (
          <button type="button" onClick={() => act.jump(all[0].reply_to)} className="chat-quote text-start">
            {quotedName && <b dir="auto" className="truncate text-start">{quotedName}</b>}
            <span dir="auto" className="line-clamp-2 text-start">{quoted.id ? quoteText(quoted, L) : L('اضغط لعرض الرسالة', 'Press to see the message')}</span>
          </button>
        )}
        {gone ? <span className="italic">{L('رسالة محذوفة', 'Deleted message')}</span>
          : album ? <Album all={all} act={act} picking={picking} L={L} still={still} />
          : m.local && m.prepare ? <Going m={m} L={L} />
          : m.kind === 'image' ? <Photo item={m.media} onClick={() => act.photo(m)} alt={L('صورة، اضغط للتكبير', 'Photo, press to enlarge')} className="chat-media" />
          : m.kind === 'video' ? <Clip item={m.media} className="chat-media" />
          : m.kind === 'audio' ? <VoiceNote item={m.media} />
          : m.kind === 'file' ? <FileCard item={m.media} L={L} />
          : m.kind === 'work' ? <WorkCard work={m.media} />
          : m.kind === 'post' ? <span className="italic">{L('منشور لم يعد متاحا', 'A post that is no longer available')}</span>
          : invite ? <InviteCard chat={m.chat_id} invite={invite} /> : null}
        {words && !huge ? <p dir={textDir(text, L.dir)} className="chat-words" {...holdAll}><Rich text={text} /><Stamp m={m} mine={mine} read={read} L={L} /></p>
          : <>{huge && <p className="chat-huge">{m.body}</p>}<Stamp m={m} mine={mine} read={read} L={L} /></>}
        {!album && <Faces m={m} myId={myId} can={can && !still} act={act} L={L} />}
      </div>
      {!mine && settled && !picking && !still && <More onClick={(e) => act.menu(all[0], e.currentTarget.closest('.group').querySelector('.chat-bubble'), all)} L={L} />}
      {m.local === 'failed' && <button type="button" onClick={m.retry} aria-label={L('لم تُرسل، أعد المحاولة', 'Not sent, try again')} className="grid h-11 w-11 place-items-center self-center text-danger"><RotateCcw size={18} /></button>}
    </div>
  );
  if (still) return body;
  if (picking) {
    const canPick = settled;
    return (
      <div role="checkbox" tabIndex={canPick ? 0 : -1} aria-checked={picked} aria-disabled={!canPick} aria-label={quoteText(m, L)} onClick={() => canPick && act.pick(all)} onKeyDown={(e) => { if (canPick && [' ', 'Enter'].includes(e.key)) { e.preventDefault(); act.pick(all); } }} className={`flex w-full cursor-pointer items-center gap-2 rounded-xl text-start transition-colors ${picked ? 'bg-primary/15' : ''}`}>
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${picked ? 'bg-primary text-primary-foreground' : 'border-2 border-ink/30'} ${canPick ? '' : 'opacity-0'}`}>{picked && <Check size={14} strokeWidth={3.5} />}</span>
        <div className="pointer-events-none min-w-0 flex-1" {...FROZEN}>{body}</div>
      </div>
    );
  }
  return <Pull on={settled && can ? () => act.answer(m) : null} mine={mine} L={L}>{body}</Pull>;
}, same);
const More = ({ onClick, L }) => <button type="button" onClick={onClick} aria-label={L('خيارات الرسالة', 'Message options')} className="chat-more"><MoreHorizontal size={17} /></button>;
