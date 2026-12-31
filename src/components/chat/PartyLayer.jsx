import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2, LogOut, MonitorPlay, Phone, Send } from 'lucide-react';
import PlayerSheet from '@/components/player/Sheet';
import { shrink, startCall, useCall } from '@/lib/chat/call';
import { PARTY_EMOJI, leaveParty, partySay, sendFly, useParty } from '@/lib/chat/party';
import { enterToSend } from '@/lib/enterToSend';
import { useChats } from './Chats';
import { Avatar, useText, useTry } from './ui';
import './chat.css';

const SHADOW = { filter: 'drop-shadow(0 1px 2px rgb(0 0 0 / .9))' };
const face = (m) => ({ display_name: m.name, avatar_url: m.avatar });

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
            {l.joined ? L(`انضم ${l.joined}`, `${l.joined} joined`) : l.left ? L(`غادر ${l.left}`, `${l.left} left`) : <><span className="text-primary">{l.name || L('أنت', 'You')}</span> <bdi>{l.text}</bdi></>}
          </motion.p>))}</AnimatePresence>
      </div>
      <div aria-hidden="true">{(party.flying || []).map((f) => <span key={f.id} className="chat-fly" style={/** @type {any} */ ({ insetInlineStart: `${10 + f.x * 76}%`, '--sway': `${(f.x - 0.5) * 90}px` })}>{f.emoji}</span>)}</div>
      {party.tap && (
        <button type="button" onClick={(e) => { e.stopPropagation(); videoRef.current?.play()?.catch(() => {}); }} className="pointer-events-auto absolute inset-x-0 bottom-[112px] mx-auto min-h-12 w-fit rounded-full bg-primary px-6 text-[14.5px] font-black text-primary-foreground">{L('اضغط لتلحق بهم', 'Press to join in')}</button>
      )}
      <PlayerSheet open={open} onClose={() => setOpen(false)} side={videoRef.current?.clientWidth > 760} dir={L.dir} closeLabel={L('إغلاق', 'Close')} title={L('المشاهدة معا', 'Watching together')} hint={party.title}>
        <PartyPanel onClose={() => setOpen(false)} />
      </PlayerSheet>
    </div>
  );
}

/** Also shown where another site's player is used and nothing can be drawn over it. */
export function PartyPanel({ onClose }) {
  const L = useText();
  const party = useParty();
  const [text, setText] = useState('');
  const [run, busy] = useTry();
  const chat = useChats()?.find((c) => c.id === party.chat);
  const { phase } = useCall();
  if (!party.on) return null;
  const send = () => { const body = text.trim(); if (!body) return; setText(''); run(() => partySay(body.slice(0, 1000)).catch((e) => { setText(body); throw e; })); };
  const call = () => run(async () => { onClose(); await startCall(party.chat, chat.other, 'audio'); shrink(true); });
  const state = (m) => (m.blind ? L('يشاهد من مشغل آخر، بلا مزامنة', 'In another player, not in step') : m.ready ? L('جاهز', 'Ready') : L('يحمل الحلقة', 'Loading the episode'));
  return (
    <div className="flex min-h-0 flex-1 flex-col font-cairo" onKeyDown={(e) => e.stopPropagation()}>
      <ul className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
        {party.members.map((m) => (
          <li key={m.id} className="flex min-h-[54px] items-center gap-3">
            <Avatar person={face(m)} size={38} />
            <span className="min-w-0 flex-1"><b dir="auto" className="block truncate text-start text-[14px]">{m.me ? L('أنت', 'You') : m.name}</b><span className="block text-[12.5px] text-white/65">{state(m)}</span></span>
            {m.ready ? <Check size={17} className="text-primary" /> : !m.blind && <Loader2 size={16} className="animate-spin text-white/60" />}
          </li>))}
        {party.members.length < 2 && <li className="py-2 text-[13px] leading-relaxed text-white/70">{L('وصلت الدعوة إلى المحادثة. تبدأ المزامنة حين ينضم صديقك.', 'The invitation is in the chat. You will be in step once your friend joins.')}</li>}
        {party.blind && <li className="py-2 text-[13px] leading-relaxed text-white/70">{L('هذه الحلقة في مشغل موقع آخر لا نستطيع التحكم به. اختر سيرفرا آخر لتكونوا معا.', 'This episode is in another site’s player, which we cannot steer. Pick another server to be in step.')}</li>}
      </ul>
      <div className="flex justify-between px-3 py-1">{PARTY_EMOJI.map((e) => <motion.button key={e} type="button" whileTap={{ scale: 1.5 }} onClick={() => sendFly(e)} aria-label={L(`أرسل ${e}`, `Send ${e}`)} className="grid h-12 w-12 place-items-center text-[25px]">{e}</motion.button>)}</div>
      <div className="flex items-center gap-2 px-4 py-2">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enterToSend(send)} dir="auto" maxLength={1000} placeholder={L('اكتب رسالة', 'Message')} aria-label={L('اكتب رسالة', 'Message')} className="h-11 min-w-0 flex-1 rounded-full bg-white/10 px-4 text-[16px] text-white outline-none placeholder:text-white/50 focus:ring-2 focus:ring-primary" />
        <button type="button" disabled={!text.trim() || busy} onClick={send} aria-label={L('إرسال', 'Send')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-45"><Send size={18} className="rtl:-scale-x-100" /></button>
      </div>
      <div className="flex gap-2 px-4 pb-4 pt-1">
        {chat?.friend && !chat.group && phase === 'idle' && <button type="button" disabled={busy} onClick={call} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 text-[13.5px] font-bold"><Phone size={17} />{L('مكالمة صوتية', 'Voice call')}</button>}
        <button type="button" onClick={() => { onClose(); leaveParty(); }} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 text-[13.5px] font-bold"><LogOut size={17} />{L('مغادرة', 'Leave')}</button>
      </div>
    </div>
  );
}
