import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { ChevronDown, Ear, Ellipsis, Maximize2, MessageCircle, MessageSquareText, Mic, MicOff, MonitorOff, MonitorUp, Phone, PhoneOff, PictureInPicture2, SwitchCamera, Video, VideoOff, Volume2, X } from 'lucide-react';
import { CALL_EMOJI, answerCall, callAgain, canCallAgain, canShareScreen, declineWith, dismissCall, flipCam, hangUp, hearNow, sendEmoji, shrink, toggleCam, toggleMic, toggleScreen, toggleSpeaker, useCall, LOOKS, setLook } from '@/lib/chat/call';
import { at } from '@/lib/chat/base';
import { hueOf } from '@/lib/chat/extras';
import { clock, errorText } from '@/lib/chat/format';
import { Avatar, say, useText } from './ui';

/** Pictures only: the voice is played by call.js. */
function Stream({ stream, muted, className, mirror, style, videoRef }) {
  const el = useRef(null);
  useEffect(() => { const v = el.current; if (videoRef) videoRef.current = v; if (v && v.srcObject !== stream) { v.srcObject = stream || null; v.play?.().catch(() => {}); } });
  return <video ref={el} autoPlay playsInline muted={muted} className={className} style={{ ...style, ...(mirror ? { transform: 'scaleX(-1)' } : {}) }} />;
}
function Timer({ since }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return <span className="tabular-nums">{clock((Date.now() - since) / 1000)}</span>;
}
/** Three bars: how well the line is holding. */
function Signal({ level, L }) {
  return (
    <span role="img" aria-label={{ 1: L('الشبكة ضعيفة', 'Poor network'), 2: L('الشبكة متوسطة', 'Fair network'), 3: L('الشبكة جيدة', 'Good network') }[level]} className="inline-flex h-3.5 items-end gap-[2px]" dir="ltr">
      {[1, 2, 3].map((n) => <span key={n} className="w-[3.5px] rounded-full bg-current transition-opacity duration-300" style={{ height: `${n * 33}%`, opacity: n <= level ? 1 : 0.28 }} />)}
    </span>
  );
}
/** Writes how loud the other voice is into --voice (0..1) on the element, without rendering. */
function useVoice(stream, box) {
  const still = useReducedMotion();
  const track = stream?.getAudioTracks()[0];
  useEffect(() => {
    const el = box.current;
    if (!track || !el || still) return undefined;
    let ctx; let frame; let now = 0;
    try {
      ctx = new AudioContext();
      const ear = ctx.createAnalyser(); ear.fftSize = 512;
      ctx.createMediaStreamSource(new MediaStream([track])).connect(ear);
      const data = new Uint8Array(ear.fftSize);
      const loop = () => {
        ear.getByteTimeDomainData(data);
        let sum = 0; for (const v of data) sum += ((v - 128) / 128) ** 2;
        const loud = Math.min(1, Math.sqrt(sum / data.length) * 5);
        now += (loud - now) * (loud > now ? 0.45 : 0.1);
        el.style.setProperty('--voice', now.toFixed(3));
        frame = requestAnimationFrame(loop);
      };
      loop();
    } catch { /* the screen simply stays calm */ }
    return () => { cancelAnimationFrame(frame); el.style.setProperty('--voice', '0'); ctx?.close().catch(() => {}); };
  }, [track, box, still]);
}

const pop = { initial: { scale: 0, opacity: 0 }, animate: { scale: 1, opacity: 1 }, exit: { scale: 0, opacity: 0 }, transition: { type: 'spring', stiffness: 460, damping: 26 } };
const Round = forwardRef(({ label, on, look = '', children, ...rest }, ref) => (
  <motion.button ref={ref} type="button" aria-label={label} title={label} whileTap={{ scale: 0.86 }} {...pop} {...rest}
    className={`grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full ${look || (on ? 'bg-primary text-primary-foreground' : 'bg-white/[0.14] text-white')}`}>{children}</motion.button>
));
Round.displayName = 'Round';

/** My own picture: drag it to any corner; press it to trade places. */
function Mine({ c, area, onSwap, L, children }) {
  const x = useMotionValue(0); const y = useMotionValue(0);
  const el = useRef(null);
  const from = useRef(null);
  const [side, setSide] = useState({ right: L.dir !== 'rtl', low: false });
  const land = (_, info) => {
    const box = area.current.getBoundingClientRect();
    const me = el.current.getBoundingClientRect();
    const next = { right: me.left + me.width / 2 + info.velocity.x * 0.15 > box.left + box.width / 2, low: me.top + me.height / 2 + info.velocity.y * 0.15 > box.top + box.height / 2 };
    from.current = { x: me.left, y: me.top };
    x.set(0); y.set(0); setSide({ ...next });
  };
  // It now hangs from another corner: start where it was let go and settle there.
  useLayoutEffect(() => {
    const was = from.current; if (!was) return; from.current = null;
    const now = el.current.getBoundingClientRect();
    const spring = { type: 'spring', stiffness: 380, damping: 32 };
    animate(x, [was.x - now.left + x.get(), 0], spring); animate(y, [was.y - now.top + y.get(), 0], spring);
  });
  return (
    <motion.button ref={el} type="button" drag dragConstraints={area} dragElastic={0.12} dragMomentum={false} style={{ x, y, top: side.low ? 'auto' : 'calc(var(--safe-top) + 76px)', bottom: side.low ? 'calc(var(--safe-bottom) + 118px)' : 'auto', left: side.right ? 'auto' : 14, right: side.right ? 14 : 'auto' }}
      onDragEnd={land} onTap={onSwap} aria-label={L('تبديل الصورتين', 'Swap pictures')} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className={`absolute z-20 cursor-grab touch-none overflow-hidden rounded-[22px] bg-black shadow-2xl ring-1 ring-white/20 active:cursor-grabbing ${c.screen ? 'h-[104px] w-[168px]' : 'h-[172px] w-[116px]'}`}>{children}</motion.button>
  );
}
function Flying({ all }) {
  return <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">{all.map((f) => <span key={f.id} className="chat-fly" style={{ insetInlineStart: `${(f.own ? 8 : 52) + f.x * 36}%`, '--sway': `${(f.x - 0.5) * 90}px` }}>{f.emoji}</span>)}</div>;
}

/** Behind the call: the other person's own picture, soft and dark; their colour when they have none. */
function Backdrop({ person }) {
  const [broken, setBroken] = useState(false);
  const hue = hueOf(person);
  return (
    <span aria-hidden="true" className="chat-behind" style={{ background: `linear-gradient(160deg, hsl(${hue} 58% 30%), hsl(${hue} 64% 9%))` }}>
      {person?.avatar_url && !broken && <img src={person.avatar_url} alt="" onError={() => setBroken(true)} />}
    </span>
  );
}
/** Ringing, talking and ended, over whatever page is open. */
export default function CallScreen() {
  const c = useCall();
  const shown = c.phase !== 'idle' && !!c.other;
  const small = c.small && ['live', 'joining', 'calling', 'over'].includes(c.phase);
  const ringing = c.small && c.phase === 'ringing';
  return createPortal(<AnimatePresence>{shown && (ringing ? <Incoming key="in" c={c} /> : small ? <Pill key="small" c={c} /> : <Full key="full" c={c} />)}</AnimatePresence>, document.body);
}
function useStatus(c, L) {
  if (c.phase === 'ringing') return c.kind === 'video' ? L('يتصل بك بالفيديو', 'is video calling you') : L('يتصل بك', 'is calling you');
  if (c.phase === 'calling') return c.rings ? L('يرن عنده…', 'Ringing…') : L('جارٍ الاتصال…', 'Calling…');
  if (c.phase === 'joining') return L('جارٍ الوصل…', 'Connecting…');
  if (c.phase === 'over') return { declined: L('رفض المكالمة', 'Declined'), no_answer: L('لم يُجب', 'No answer'), lost: L('انقطع الاتصال', 'Connection lost'), unreached: L('لم يصله الاتصال، الموقع مغلق عنده', 'It did not reach them, their site is closed'), no_way: L('شبكتاكما لا تسمحان بالاتصال المباشر، جربا شبكة أخرى', 'Your networks do not allow a direct call, try another one'), elsewhere: L('أُجيب من جهاز آخر', 'Answered on another device') }[c.ended] || L('انتهت المكالمة', 'Call ended');
  return c.weak ? L('انقطعت الشبكة، نعيد الوصل…', 'Network dropped, reconnecting…') : <Timer since={c.since} />;
}
/** Someone is calling: a banner from the top, as the phone's own calls look, in Zord's light. */
function Incoming({ c }) {
  const L = useText();
  const guard = (p) => Promise.resolve(p).catch((e) => say(errorText(e, L.lang)));
  const video = c.kind === 'video';
  // Swipe the whole banner: right answers, left declines. Plain pointer events, as in Choice.
  const from = useRef(null);
  const moved = useRef(false);
  const rest = (el) => { from.current = null; el.style.translate = ''; };
  const swipe = {
    onPointerDown: (e) => { from.current = { x: e.clientX, by: 0 }; moved.current = false; },
    onPointerMove: (e) => {
      if (!from.current) return;
      const by = e.clientX - from.current.x; from.current.by = by;
      if (Math.abs(by) > 12) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId); }
      if (moved.current) e.currentTarget.style.translate = `${by}px 0`;
    },
    onPointerUp: (e) => { const by = from.current?.by || 0; rest(e.currentTarget); if (by > 110) guard(answerCall()); else if (by < -110) hangUp(); },
    onPointerCancel: (e) => rest(e.currentTarget),
    onClickCapture: (e) => { if (moved.current) { e.stopPropagation(); moved.current = false; } },
  };
  const btn = 'flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full text-[15px] font-black transition-transform active:scale-95';
  return (
    <motion.section {...swipe} data-zord-call role="alertdialog" aria-label={L(`${c.other.display_name} يتصل بك`, `${c.other.display_name} is calling`)} dir={L.dir} initial={{ y: -190, scale: 0.9 }} animate={{ y: 0, scale: 1 }} exit={{ y: -210, opacity: 0 }} transition={{ type: 'spring', stiffness: 330, damping: 27 }}
      className="chat-incoming on-dark touch-pan-y select-none fixed inset-x-2.5 z-[91] mx-auto max-w-[430px] overflow-hidden rounded-[30px] p-3.5 font-cairo text-white" style={{ top: 'calc(var(--safe-top) + 10px)' }}>
      <Backdrop person={c.other} />
      <button type="button" onClick={() => shrink(false)} aria-label={L('عرض المكالمة كاملة', 'Open the call')} className="relative flex w-full items-center gap-4 text-start">
        <span className="chat-caller is-ringing m-1"><i /><i /><i /><Avatar person={c.other} size={68} /></span>
        <span className="min-w-0 flex-1"><b dir="auto" className="block truncate text-start text-[18px] font-black leading-snug">{c.other.display_name}</b><span className="flex items-center gap-1.5 text-[13.5px] text-white/80">{video ? <Video size={15} /> : <Phone size={14} />}{video ? L('مكالمة فيديو واردة', 'Incoming video call') : L('مكالمة صوتية واردة', 'Incoming voice call')}</span></span>
        <Maximize2 size={17} className="me-1 text-white/70" />
      </button>
      <p className="relative mt-2 text-center text-[12px] text-white/70">{L('اسحب يمينا للرد، ويسارا للرفض', 'Swipe right to answer, left to decline')}</p>
      <div className="relative mt-2 flex gap-2.5">
        <button type="button" onClick={hangUp} className={`${btn} bg-[#d92f45]`}><PhoneOff size={20} />{L('رفض', 'Decline')}</button>
        <button type="button" onClick={() => guard(answerCall())} className={`${btn} chat-answer bg-[#2fbf71] text-[#04150b]`}>{video ? <Video size={21} /> : <Phone size={20} />}{L('رد', 'Answer')}</button>
      </div>
    </motion.section>
  );
}
/** The call made small: a bar at the top of any page. It can be pulled down when it covers something. */
function Pill({ c }) {
  const L = useText();
  const status = useStatus(c, L);
  const moved = useRef(false);
  const press = (f) => () => { if (!moved.current) f(); }; // letting go after a pull is not a press
  return (
    <motion.div data-zord-call dir={L.dir} initial={{ y: -90, scale: 0.86, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -90, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className="pointer-events-none fixed inset-x-2 z-[81]" style={{ top: 'calc(var(--header-offset) + 6px)' }}>
      <motion.section aria-label={L(`مكالمة مع ${c.other.display_name}`, `Call with ${c.other.display_name}`)} drag="y" dragMomentum={false} dragElastic={0.08} dragConstraints={{ top: -52, bottom: Math.max(0, window.innerHeight - 220) }}
        onDragStart={() => { moved.current = true; }} onDragEnd={() => { setTimeout(() => { moved.current = false; }, 60); }}
        className="chat-bar on-dark pointer-events-auto relative mx-auto flex max-w-[420px] touch-none items-center gap-1 overflow-hidden rounded-full py-1.5 pe-1.5 ps-2 font-cairo text-white">
        <Backdrop person={c.other} />
        <button type="button" onClick={press(() => shrink(false))} aria-label={L('تكبير المكالمة', 'Open call')} className="relative flex min-h-11 min-w-0 flex-1 items-center gap-3 text-start">
          <Avatar person={c.other} size={40} />
          <span className="min-w-0 flex-1"><b className="block truncate text-start text-[14.5px] leading-snug"><bdi>{c.other.display_name}</bdi></b><span className="flex items-center gap-2 text-[13px] font-bold text-white/85">{status}{c.phase === 'live' && <Signal level={c.signal} L={L} />}</span></span>
        </button>
        {c.phase !== 'over' && <><button type="button" onClick={press(toggleMic)} aria-pressed={!c.mic} aria-label={c.mic ? L('كتم الميكروفون', 'Mute') : L('تشغيل الميكروفون', 'Unmute')} className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full ${c.mic ? '' : 'bg-white/[0.2]'}`}>{c.mic ? <Mic size={19} /> : <MicOff size={19} />}</button>
        <button type="button" onClick={press(hangUp)} aria-label={L('إنهاء المكالمة', 'End call')} className="relative grid h-11 w-[3.6rem] shrink-0 place-items-center rounded-full bg-[#d92f45]"><PhoneOff size={19} /></button></>}
      </motion.section>
    </motion.div>
  );
}
function Full({ c }) {
  const L = useText();
  const status = useStatus(c, L);
  const box = useRef(null);
  const big = useRef(null);
  const navigate = useNavigate();
  const [swap, setSwap] = useState(false);
  const [sheet, setSheet] = useState(''); // '', 'more' or 'say'
  const [quiet, setQuiet] = useState(false); // controls out of the way
  const guard = (p) => Promise.resolve(p).catch((e) => say(errorText(e, L.lang)));
  const live = c.phase === 'live';
  const ringing = c.phase === 'ringing';
  const talking = ['live', 'joining', 'calling'].includes(c.phase);
  const theirs = live && c.theirCam && c.remote?.getVideoTracks().length > 0;
  const mine = c.local && c.cam && c.phase !== 'over';
  const swapped = swap && theirs && mine;
  const again = canCallAgain();
  useVoice(live && !theirs ? c.remote : null, box);
  useEffect(() => { setSheet(c.phase === 'ringing' && c.saying ? 'say' : ''); }, [c.phase, c.saying]);

  // While watching, the buttons leave after a few seconds and come back on touch.
  const idle = useRef(null);
  const wake = useCallback(() => { setQuiet(false); clearTimeout(idle.current); idle.current = setTimeout(() => setQuiet(true), 4500); }, []);
  useEffect(() => { if (!theirs) { clearTimeout(idle.current); setQuiet(false); return undefined; } wake(); return () => clearTimeout(idle.current); }, [theirs, wake]);
  const away = quiet && theirs && !sheet;
  const myFx = { filter: LOOKS[c.look || 'none'][2] };
  const theirFx = { filter: c.theirScreen ? 'none' : LOOKS[c.theirLook || 'none'][2] };
  const me = (cls) => <Stream key={c.tick} style={c.screen ? undefined : myFx} stream={c.local} muted mirror={c.facing === 'user'} className={cls} />;
  const inset = document.pictureInPictureEnabled && theirs && !swapped;
  const float = () => (document.pictureInPictureElement ? document.exitPictureInPicture() : big.current?.requestPictureInPicture())?.catch(() => {});
  const chat = () => { shrink(true); navigate(at(`/${c.chat}`)); };
  const row = 'flex min-h-[52px] w-full items-center gap-4 rounded-2xl px-4 text-start text-[15.5px] font-bold active:bg-white/10';
  const replies = [L('لا أستطيع الرد الآن. ما الأمر؟', 'Can’t talk now. What’s up?'), L('سأتصل بك بعد قليل', 'I’ll call you soon'), L('سأتصل بك لاحقا', 'I’ll call you later'), L('أرسل لي رسالة', 'Send me a message')];

  return (
    <motion.div ref={box} data-zord-call data-zord-overlay dir={L.dir} role="dialog" aria-modal="true" aria-label={L(`مكالمة مع ${c.other.display_name}`, `Call with ${c.other.display_name}`)}
      initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 60 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      onPointerMove={(e) => { if (theirs && e.pointerType === 'mouse') wake(); }} onKeyDown={theirs ? wake : undefined}
      className={`chat-call on-dark fixed inset-0 z-[90] flex flex-col overflow-clip font-cairo text-white ${live ? 'is-live' : ''} ${c.phase === 'over' ? 'is-over' : ''}`}>
      {!theirs && <Backdrop person={c.other} />}
      {!theirs && mine && ['calling', 'joining'].includes(c.phase) && <div className="absolute inset-0 opacity-60">{me('h-full w-full object-cover')}</div>}
      {theirs ? (
        <motion.div initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="absolute inset-0 bg-black" onClick={() => { if (sheet) setSheet(''); else if (away) wake(); else setQuiet(true); }}>
          {swapped ? me('h-full w-full object-cover') : <Stream videoRef={big} style={theirFx} stream={c.remote} muted className="h-full w-full object-contain" />}
        </motion.div>
      ) : null}

      <motion.header animate={{ y: away ? -110 : 0, opacity: away ? 0 : 1 }} className={`relative z-10 flex items-start gap-2 px-3 ${theirs ? 'bg-gradient-to-b from-black/75 to-transparent pb-10' : ''}`} style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>
        {talking ? <button type="button" onClick={() => shrink(true)} aria-label={L('تصغير المكالمة', 'Minimise call')} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/[0.13]"><ChevronDown size={24} /></button> : <span className="h-12 w-12 shrink-0" />}
        <div className="min-w-0 flex-1 pt-0.5 text-center">
          <p dir="auto" className={`truncate text-center font-black leading-tight ${theirs ? 'text-[18px]' : 'text-[25px]'}`}>{c.other.display_name}</p>
          <AnimatePresence mode="wait"><motion.p key={c.phase + c.weak} aria-live="polite" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="mt-1 flex items-center justify-center gap-2 text-[14.5px] text-white/90">{status}{live && <Signal level={c.signal} L={L} />}</motion.p></AnimatePresence>
        </div>
        {talking && c.chat ? <button type="button" onClick={chat} aria-label={L('فتح المحادثة', 'Open the chat')} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/[0.13]"><MessageCircle size={20} /></button> : <span className="h-12 w-12 shrink-0" />}
      </motion.header>

      {!theirs && (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-6 pb-40 text-center">
          <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: c.phase === 'over' ? 0.9 : 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} className={`chat-caller ${['ringing', 'calling', 'joining'].includes(c.phase) ? 'is-ringing' : ''}`}><i /><i /><i /><Avatar person={c.other} size={168} /></motion.span>
          {live && <div className="flex min-h-8 flex-col items-center gap-2 text-[13.5px]">
            {!c.theirMic && <p className="inline-flex items-center gap-2 rounded-full bg-black/45 px-3.5 py-1.5"><MicOff size={15} />{L(`${c.other.display_name} كتم الميكروفون`, `${c.other.display_name} is muted`)}</p>}
            {c.signal === 1 && <p className="rounded-full bg-black/45 px-3.5 py-1.5">{L('الشبكة ضعيفة، نقدّم الصوت على الصورة', 'Weak network: voice comes before picture')}</p>}</div>}
        </div>
      )}
      {theirs && !c.theirMic && <p className="absolute inset-x-0 z-10 mx-auto flex w-fit items-center gap-2 rounded-full bg-black/60 px-3.5 py-1.5 text-[13px] font-bold" style={{ top: 'calc(var(--safe-top) + 76px)' }}><MicOff size={14} />{L('الميكروفون مكتوم عنده', 'Their microphone is off')}</p>}
      <AnimatePresence>{mine && (theirs || live) && <Mine key="mine" c={c} area={box} L={L} onSwap={() => theirs && setSwap((v) => !v)}>{swapped ? <Stream style={theirFx} stream={c.remote} muted className="pointer-events-none h-full w-full object-cover" /> : me('pointer-events-none h-full w-full object-cover')}</Mine>}</AnimatePresence>
      {c.screen && <p className="absolute inset-x-0 z-10 mx-auto w-fit rounded-full bg-black/60 px-4 py-2 text-[13px] font-bold" style={{ top: 'calc(var(--safe-top) + 116px)' }}>{L('شاشتك ظاهرة له الآن', 'They can see your screen')}</p>}
      {live && c.hushed && <button type="button" onClick={hearNow} className="absolute inset-x-0 z-20 mx-auto min-h-12 w-fit rounded-full bg-primary px-6 text-[15px] font-black text-primary-foreground" style={{ bottom: 'calc(var(--safe-bottom) + 128px)' }}>{L('اضغط لتسمع الصوت', 'Press to hear')}</button>}
      <Flying all={c.flying || []} />
      {sheet && <button type="button" tabIndex={-1} aria-label={L('إغلاق القائمة', 'Close the menu')} onClick={() => setSheet('')} className="absolute inset-0 z-[19]" />}

      <motion.footer initial={{ y: 140 }} animate={{ y: away ? 240 : 0 }} transition={{ type: 'spring', stiffness: 340, damping: 34 }} className="absolute inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[460px] px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}>
        {ringing ? (
          <>
            <AnimatePresence>{sheet === 'say' && <motion.div key="say" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="chat-island mb-3 p-2">{replies.map((r) => <button key={r} type="button" className={row} onClick={() => guard(declineWith(r))}>{r}</button>)}</motion.div>}</AnimatePresence>
            {sheet !== 'say' && <p className="pb-5 text-center text-[13.5px] text-white/75">{L('اسحب الزر للأعلى أو اضغط عليه', 'Swipe a button up, or tap it')}</p>}
            <div className="flex items-end justify-between px-4 pb-4">
              <Choice pull label={L('رفض', 'Decline')} look="!w-[4.6rem] bg-[#d92f45] text-white" onClick={hangUp}><PhoneOff size={29} /></Choice>
              <Choice small label={L('رسالة', 'Message')} aria-expanded={sheet === 'say'} look="bg-white/[0.16] text-white" onClick={() => setSheet(sheet ? '' : 'say')}><MessageSquareText size={22} /></Choice>
              <Choice pull label={L('رد', 'Answer')} look="chat-answer bg-[#2fbf71] text-[#04150b]" ref={(el) => el?.focus({ preventScroll: true })} onClick={() => guard(answerCall())}>{c.kind === 'video' ? <Video size={31} /> : <Phone size={29} />}</Choice>
            </div>
          </>
        ) : c.phase === 'over' ? again && (
          <div className="flex items-end justify-around px-4 pb-4">
            <Choice label={L('إغلاق', 'Close')} look="bg-white/[0.16] text-white" onClick={dismissCall}><X size={29} /></Choice>
            <Choice label={L('رسالة', 'Message')} look="bg-white/[0.16] text-white" onClick={() => { dismissCall(); navigate(at(`/${c.chat}`)); }}><MessageCircle size={27} /></Choice>
            <Choice label={L('اتصال مجددا', 'Call again')} look="bg-[#2fbf71] text-[#04150b]" onClick={() => guard(callAgain())}>{c.kind === 'video' ? <Video size={31} /> : <Phone size={29} />}</Choice>
          </div>
        ) : (
          <div className="chat-island">
            <AnimatePresence initial={false}>{sheet === 'more' && (
              <motion.div key="more" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                <div className="p-2 pb-0">
                  {live && <div className="flex justify-between px-1 pb-1">{CALL_EMOJI.map((e) => <motion.button key={e} type="button" whileTap={{ scale: 1.5 }} onClick={() => { sendEmoji(e); wake(); }} aria-label={L(`أرسل ${e}`, `Send ${e}`)} className="grid h-12 w-12 place-items-center text-[26px]">{e}</motion.button>)}</div>}
                  {c.cam && !c.screen && <div role="group" aria-label={L('فلاتر الصورة', 'Picture filters')} className="flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:none]">{Object.entries(LOOKS).map(([id, [ar, en]]) => <button key={id} type="button" aria-pressed={c.look === id} onClick={() => { setLook(id); wake(); }} className={`min-h-11 shrink-0 rounded-full px-4 text-[13.5px] font-bold ${c.look === id ? 'bg-primary text-primary-foreground' : 'bg-white/10'}`}>{L(ar, en)}</button>)}</div>}
                  {live && canShareScreen() && <button type="button" className={row} aria-pressed={c.screen} onClick={() => { setSheet(''); guard(toggleScreen()); }}>{c.screen ? <MonitorOff size={21} /> : <MonitorUp size={21} />}{c.screen ? L('إيقاف مشاركة الشاشة', 'Stop sharing') : L('مشاركة الشاشة', 'Share screen')}</button>}
                  {inset && <button type="button" className={row} onClick={() => { setSheet(''); float(); }}><PictureInPicture2 size={21} />{L('نافذة عائمة', 'Floating window')}</button>}
                  {c.chat && <button type="button" className={row} onClick={chat}><MessageCircle size={21} />{L('إرسال رسالة', 'Send a message')}</button>}
                </div>
              </motion.div>
            )}</AnimatePresence>
            <div className="flex items-center justify-between p-3">
              <Round label={L('المزيد', 'More')} aria-expanded={sheet === 'more'} on={sheet === 'more'} onClick={() => setSheet(sheet ? '' : 'more')}><Ellipsis size={25} /></Round>
              {!c.screen && <Round label={c.cam ? L('إيقاف الكاميرا', 'Turn camera off') : L('تشغيل الكاميرا', 'Turn camera on')} aria-pressed={c.cam} on={c.cam} onClick={() => guard(toggleCam())}>{c.cam ? <Video size={24} /> : <VideoOff size={24} />}</Round>}
              {c.cam && !c.screen && !canShareScreen() && <Round label={L('تبديل الكاميرا', 'Switch camera')} onClick={() => guard(flipCam())}><SwitchCamera size={23} /></Round>}
              {c.speaker !== null && !c.cam && <Round label={c.speaker ? L('الصوت من سماعة الأذن', 'Use the earpiece') : L('مكبر الصوت', 'Speaker')} aria-pressed={c.speaker} on={c.speaker} onClick={() => guard(toggleSpeaker())}>{c.speaker ? <Volume2 size={24} /> : <Ear size={23} />}</Round>}
              <Round label={c.mic ? L('كتم الميكروفون', 'Mute') : L('تشغيل الميكروفون', 'Unmute')} aria-pressed={!c.mic} on={!c.mic} onClick={toggleMic}>{c.mic ? <Mic size={23} /> : <MicOff size={23} />}</Round>
              <Round label={L('إنهاء المكالمة', 'End call')} look="!w-[4.6rem] bg-[#d92f45] text-white" onClick={hangUp}><PhoneOff size={25} /></Round>
            </div>
          </div>
        )}
      </motion.footer>
    </motion.div>
  );
}
/** A big round answer with its name under it, as an incoming call has. */
const Choice = forwardRef(({ label, look, small, pull, onClick, children, ...rest }, ref) => {
  const face = useRef(null);
  const from = useRef(null); // where the finger landed; `up` is how far it has pulled
  const pulled = useRef(false);
  // Plain pointer events: a framer drag here would keep the ended call's screen from ever leaving the page.
  const grab = pull && {
    onPointerDown: (e) => { from.current = { y: e.clientY, up: 0 }; pulled.current = false; face.current.style.transition = 'none'; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e) => {
      if (!from.current) return;
      const up = Math.min(150, Math.max(0, from.current.y - e.clientY));
      from.current.up = up;
      if (up > 8) pulled.current = true;
      face.current.style.transform = pulled.current ? `translateY(${-up}px) scale(${1 + Math.min(1, up / 100) * 0.18})` : '';
    },
    onPointerUp: () => { const far = from.current?.up >= 100; drop(); if (far) onClick(); },
    onPointerCancel: () => drop(),
  };
  const drop = () => { from.current = null; if (face.current) Object.assign(face.current.style, { transition: '', transform: '' }); };
  return (
    <button ref={ref} type="button" {...rest} {...grab} onClick={() => { if (pulled.current) pulled.current = false; else onClick(); }} className={`flex w-[92px] flex-col items-center gap-2.5 text-[14px] font-bold outline-none ${pull ? 'touch-none select-none' : ''}`}>
      <span ref={face} className={`grid place-items-center rounded-full transition-transform duration-200 active:scale-90 ${small ? 'h-[54px] w-[54px]' : 'h-[72px] w-[72px]'} ${look}`}>{children}</span>{label}
    </button>
  );
});
Choice.displayName = 'Choice';
