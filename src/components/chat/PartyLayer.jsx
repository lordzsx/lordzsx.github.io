import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2, LogOut, Minus, MonitorPlay, Phone, Play, Plus, Send, Timer, Users } from 'lucide-react';
import PlayerSheet from '@/components/player/Sheet';
import { useMine } from '@/lib/chat/me';
import { shrink, startCall, useCall } from '@/lib/chat/call';
import { readInvite } from '@/lib/chat/partySync';
import { PARTY_EMOJI, countTogether, leaveParty, partySay, sendFly, shiftMine, startNow, useParty } from '@/lib/chat/party';
import * as api from '@/lib/chat/api';
import { clock, mergeMessages } from '@/lib/chat/format';
import { useLive } from '@/lib/chat/live';
import { enterToSend } from '@/lib/enterToSend';
import { quoteText } from './Bubble';
import { useChats } from './Chats';
import Rich from './Rich';
import { Avatar, useText, useTry } from './ui';
import './chat.css';

/** The count everybody presses play on. */
export function Count({ n, L }) {
  if (n === null || n === undefined) return null;
  return createPortal(<div aria-live="assertive" className="pointer-events-none fixed inset-0 z-[182] grid place-items-center font-cairo text-white"><motion.span key={n} initial={{ scale: 1.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.22 }} className={`font-black [text-shadow:0_4px_30px_rgb(0_0_0/.9),0_0_6px_rgb(0_0_0/.9)] ${n ? 'text-[120px] tabular-nums' : 'rounded-full bg-primary px-8 py-3 text-[26px] text-primary-foreground'}`}>{n || L('شغّل الآن', 'Press play now')}</motion.span></div>, document.fullscreenElement || document.body);
}
const deed = (l, L) => ({ play: L('شغّل', 'pressed play'), pause: L('أوقف مؤقتا', 'paused'), seek: L(`انتقل إلى ${clock(l.at)}`, `went to ${clock(l.at)}`) }[l.did]);
const small = 'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-3 text-[13.5px] font-bold active:scale-[.98] disabled:opacity-45';
const SHADOW = { filter: 'drop-shadow(0 1px 2px rgb(0 0 0 / .9))' };
const face = (m) => ({ user_id: m.user, display_name: m.name, avatar_url: m.avatar });

/** Watching together, over the picture: who is here, what they say, and the way out. */
export default function PartyLayer({ party, videoRef, quiet, low }) {
  const L = useText();
  const [open, setOpen] = useState(false);
  const others = (party.members || []).filter((m) => !m.me);
  const slow = others.filter((m) => !m.ready && !m.blind);
  const status = !others.length ? L('بانتظار أصدقائك', 'Waiting for your friends')
    : party.wait && slow.length ? L(`ننتظر ${slow[0].name}`, `Waiting for ${slow[0].name}`) : party.wait ? L('نجهز الحلقة', 'Getting ready') : '';
  return (
    <div dir={L.dir} className="pointer-events-none absolute inset-0 z-[32] overflow-hidden font-cairo text-white">
      <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }} aria-label={L('المشاهدة معا', 'Watching together')}
        className={`absolute right-2 top-[58px] flex min-h-11 items-center gap-2 px-2 transition-opacity duration-300 ${quiet && !status ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'}`} style={SHADOW}>
        {status && <span className="text-[13px] font-bold">{status}</span>}
        <span className="flex items-center">{others.length ? others.slice(0, 4).map((m, i) => <span key={m.id} className={`${i ? '-ms-2' : ''} rounded-full ${m.ready || m.blind ? '' : 'opacity-55'}`}><Avatar person={face(m)} size={30} /></span>) : <MonitorPlay size={22} />}</span>
      </button>
      <div aria-live="polite" className={`absolute right-3 flex max-w-[70%] flex-col items-start gap-1.5 ${low ? 'bottom-[104px]' : 'bottom-9'}`}>
        <AnimatePresence initial={false}>{(party.lines || []).map((l) => (
          <motion.p key={l.id} layout initial={{ opacity: 0, x: 26 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} dir="auto" className="text-[14.5px] font-bold leading-snug [text-shadow:0_1px_3px_rgb(0_0_0/.95),0_0_10px_rgb(0_0_0/.6)]">
            {l.joined ? L(`انضم ${l.joined}`, `${l.joined} joined`) : l.left ? L(`غادر ${l.left}`, `${l.left} left`) : <><span className="text-primary">{l.name || L('أنت', 'You')}</span> <bdi>{l.did ? deed(l, L) : l.text}</bdi></>}
          </motion.p>))}</AnimatePresence>
      </div>
      <div aria-hidden="true">{(party.flying || []).map((f) => <span key={f.id} className="chat-fly" style={/** @type {any} */ ({ insetInlineStart: `${10 + f.x * 76}%`, '--sway': `${(f.x - 0.5) * 90}px` })}>{f.emoji}</span>)}</div>
      {party.wait && slow.length > 0 && !party.tap && party.members.some((m) => m.ready) && <button type="button" onClick={(e) => { e.stopPropagation(); startNow(); }} className="pointer-events-auto absolute inset-x-0 bottom-[112px] mx-auto flex min-h-11 w-fit items-center gap-2 rounded-full bg-primary px-5 text-[14px] font-black text-primary-foreground"><Play size={16} fill="currentColor" />{L('ابدأ دون انتظار', 'Start without waiting')}</button>}
      <Count n={party.count} L={L} />
      {party.tap && (
        <button type="button" onClick={(e) => { e.stopPropagation(); videoRef.current?.play()?.catch(() => {}); }} className="pointer-events-auto absolute inset-x-0 bottom-[112px] mx-auto min-h-12 w-fit rounded-full bg-primary px-6 text-[14.5px] font-black text-primary-foreground">{L('اضغط لتلحق بهم', 'Press to join in')}</button>
      )}
      <PlayerSheet open={open} onClose={() => setOpen(false)} side={videoRef.current?.clientWidth > 760} dir={L.dir} closeLabel={L('إغلاق', 'Close')} title={L('المشاهدة معا', 'Watching together')} hint={party.title}>
        <PartyPanel onClose={() => setOpen(false)} />
      </PlayerSheet>
    </div>
  );
}

/** The last words of the chat, so that nobody leaves the episode to read them. */
function Talk({ chat, names, sent, L }) {
  const [rows, setRows] = useState([]);
  useEffect(() => { let live = true; api.messages(chat, undefined, 30).then((all) => live && setRows(all), () => {}); return () => { live = false; }; }, [chat]);
  useLive('message', (m) => { if (m.chat_id === chat) setRows((now) => mergeMessages(now, [m])); });
  useLive('unsent', (u) => setRows((now) => now.filter((m) => m.id !== u.id)));
  useLive('edited', (e) => setRows((now) => now.map((m) => (m.id === e.id ? { ...m, body: e.body } : m))));
  const all = useMemo(() => mergeMessages(rows, sent).filter((m) => !m.deleted_at && m.kind !== 'call').slice(-40), [rows, sent]);
  return (
    <ul role="log" aria-label={L('الرسائل', 'Messages')} className="flex min-h-0 flex-1 flex-col-reverse gap-2 overflow-y-auto overscroll-contain px-4 py-3">
      {[...all].reverse().map((m) => {
        const name = names.get(m.sender_id);
        return <li key={m.id} className="text-[14.5px] leading-snug [overflow-wrap:anywhere]"><b className={`me-1.5 ${name?.me ? 'text-white/65' : 'text-primary'}`}><bdi>{name?.me ? L('أنت', 'You') : name?.name || L('عضو', 'Member')}</bdi></b><bdi>{m.kind === 'text' ? <Rich text={readInvite(m.body) ? quoteText(m, L) : m.body} /> : quoteText(m, L)}</bdi></li>;
      })}
    </ul>
  );
}

/** Also shown where another site's player is used and nothing can be drawn over it. */
export function PartyPanel({ onClose }) {
  const L = useText();
  const party = useParty();
  const [text, setText] = useState('');
  // Beside the picture on a phone the panel is short: the talk comes first, the rest is one press away.
  const [more, setMore] = useState(false);
  const [run, busy] = useTry();
  const chat = useChats()?.find((c) => c.id === party.chat);
  const [sent, setSent] = useState([]);
  const me = useMine();
  const names = useMemo(() => new Map([...(chat?.other?.user_id ? [[chat.other.user_id, { name: chat.other.display_name }]] : []), ...(party.members || []).map((m) => [m.user, { name: m.name }]), [me?.user_id, { me: true }]]), [party.members, chat, me]);
  const { phase } = useCall();
  if (!party.on) return null;
  const send = () => { const body = text.trim(); if (!body) return; setText(''); run(() => partySay(body.slice(0, 1000)).then((m) => { if (m) setSent((now) => [...now.slice(-20), m]); }).catch((e) => { setText(body); throw e; })); };
  const call = () => run(async () => { onClose(); await startCall(party.chat, chat.other, 'audio'); shrink(true); });
  const state = (m) => (m.blind ? L('يشاهد من مشغل آخر، بلا مزامنة', 'In another player, not in step') : m.ready ? L('جاهز', 'Ready') : L('يحمل الحلقة', 'Loading the episode'));
  return (
    <div className="flex min-h-0 flex-1 flex-col font-cairo" onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" aria-expanded={more} onClick={() => setMore((now) => !now)} className="hidden min-h-9 shrink-0 items-center justify-center gap-2 text-[12.5px] font-bold text-white/70 [@container_dock_(max-height:400px)]:flex [@container_dock_(max-height:200px)]:hidden"><Users size={15} />{more ? L('العودة إلى الكلام', 'Back to the talk') : L(`المشاهدون ${party.members.length}`, `Watching ${party.members.length}`)}</button>
      <ul className={`max-h-[30%] shrink-0 overflow-y-auto border-b border-white/10 px-4 py-2 ${more ? '[@container_dock_(max-height:400px)]:max-h-none [@container_dock_(max-height:400px)]:flex-1' : '[@container_dock_(max-height:400px)]:hidden'}`}>
        {party.members.map((m) => (
          <li key={m.id} className="flex min-h-[46px] items-center gap-3">
            <Avatar person={face(m)} size={34} />
            <span className="min-w-0 flex-1"><b dir="auto" className="block truncate text-start text-[14px]">{m.me ? L('أنت', 'You') : m.name}</b><span className="block text-[12.5px] text-white/65">{state(m)}</span></span>
            {m.ready ? <Check size={17} className="text-primary" /> : !m.blind && <Loader2 size={16} className="animate-spin text-white/60" />}
          </li>))}
        {party.members.length < 2 && <li className="py-2 text-[13px] leading-relaxed text-white/70">{L('وصلت الدعوة إلى المحادثة. تبدأ المزامنة حين ينضم صديقك.', 'The invitation is in the chat. You will be in step once your friend joins.')}</li>}
        {party.blind && <li className="py-2 text-[13px] leading-relaxed text-white/70">{L('هذه الحلقة في مشغل موقع آخر لا نستطيع التحكم به. اختر سيرفرا آخر لتكونوا معا.', 'This episode is in another site’s player, which we cannot steer. Pick another server to be in step.')}</li>}
      </ul>
      {(party.members.some((m) => m.blind) || party.blind) && party.members.length > 1 && (
        <div className={`shrink-0 px-4 pt-3 ${more ? '' : '[@container_dock_(max-height:400px)]:hidden'}`}><button type="button" disabled={typeof party.count === 'number'} onClick={() => { onClose(); countTogether(); }} className={`${small} w-full !bg-primary text-primary-foreground`}><Timer size={18} />{L('عد تنازلي لنبدأ معا', 'Count down and start together')}</button></div>
      )}
      {!party.blind && party.members.length > 1 && (
        <div className={`flex shrink-0 items-center gap-2 px-4 pt-3 ${more ? '' : '[@container_dock_(max-height:400px)]:hidden'}`}><span className="min-w-0 flex-1 text-[13px] leading-snug text-white/75">{L('الصورة عندي متأخرة أو متقدمة عنهم؟', 'Is my picture behind or ahead of theirs?')}</span>
          <button type="button" onClick={() => shiftMine(-0.5)} aria-label={L('أخّر صورتي نصف ثانية', 'Move mine back half a second')} className={`${small} w-11 !px-0`}><Minus size={17} /></button>
          <bdi dir="ltr" aria-live="polite" className="w-12 text-center text-[13.5px] font-bold tabular-nums">{party.shift > 0 ? '+' : ''}{party.shift || 0}</bdi>
          <button type="button" onClick={() => shiftMine(0.5)} aria-label={L('قدّم صورتي نصف ثانية', 'Move mine ahead half a second')} className={`${small} w-11 !px-0`}><Plus size={17} /></button></div>
      )}
      <div className={`flex min-h-0 flex-1 flex-col ${more ? '[@container_dock_(max-height:400px)]:hidden' : ''}`}><Talk chat={party.chat} names={names} sent={sent} L={L} /></div>
      <div className={`flex shrink-0 justify-between px-3 py-1 [@container_dock_(max-height:240px)]:hidden ${more ? '[@container_dock_(max-height:400px)]:hidden' : ''}`}>{PARTY_EMOJI.map((e) => <motion.button key={e} type="button" whileTap={{ scale: 1.5 }} onClick={() => sendFly(e)} aria-label={L(`أرسل ${e}`, `Send ${e}`)} className="grid h-12 w-12 place-items-center text-[25px]">{e}</motion.button>)}</div>
      <div className={`flex shrink-0 items-center gap-2 px-4 py-2 ${more ? '[@container_dock_(max-height:400px)]:hidden' : ''}`}>
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enterToSend(send)} dir="auto" maxLength={1000} placeholder={L('اكتب رسالة', 'Message')} aria-label={L('اكتب رسالة', 'Message')} className="h-11 min-w-0 flex-1 rounded-full bg-white/10 px-4 text-[16px] text-white outline-none placeholder:text-white/50 focus:ring-2 focus:ring-primary" />
        <button type="button" disabled={!text.trim() || busy} onClick={send} aria-label={L('إرسال', 'Send')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-45"><Send size={18} className="rtl:-scale-x-100" /></button>
      </div>
      <div className={`flex shrink-0 gap-2 px-4 pb-4 pt-1 ${more ? '' : '[@container_dock_(max-height:400px)]:hidden'}`}>
        {chat?.friend && !chat.group && phase === 'idle' && <button type="button" disabled={busy} onClick={call} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 text-[13.5px] font-bold"><Phone size={17} />{L('مكالمة صوتية', 'Voice call')}</button>}
        <button type="button" onClick={() => { onClose(); leaveParty(); }} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 text-[13.5px] font-bold"><LogOut size={17} />{L('مغادرة', 'Leave')}</button>
      </div>
    </div>
  );
}
