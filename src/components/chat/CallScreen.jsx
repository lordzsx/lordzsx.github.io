import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { Maximize2, MessageCircle, Mic, MicOff, Minimize2, MonitorOff, MonitorUp, Phone, PhoneOff, PictureInPicture2, Smile, SwitchCamera, Video, VideoOff } from 'lucide-react';
import { CALL_EMOJI, answerCall, canShareScreen, flipCam, hangUp, hearNow, sendEmoji, shrink, toggleCam, toggleMic, toggleScreen, useCall } from '@/lib/chat/call';
import { at } from '@/lib/chat/base';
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
    className={`grid h-[58px] w-[58px] shrink-0 place-items-center rounded-full ${look || (on ? 'bg-white text-black' : 'bg-white/[0.17] text-white')}`}>{children}</motion.button>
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
  const btn = 'flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full text-[15px] font-black transition-transform active:scale-95';
  return (
    <motion.section data-zord-call role="alertdialog" aria-label={L(`${c.other.display_name} يتصل بك`, `${c.other.display_name} is calling`)} dir={L.dir} initial={{ y: -190, scale: 0.9 }} animate={{ y: 0, scale: 1 }} exit={{ y: -210, opacity: 0 }} transition={{ type: 'spring', stiffness: 330, damping: 27 }}
      className="chat-incoming on-dark fixed inset-x-2.5 z-[91] mx-auto max-w-[430px] overflow-hidden rounded-[30px] p-3.5 font-cairo text-white" style={{ top: 'calc(var(--safe-top) + 10px)' }}>
      <button type="button" onClick={() => shrink(false)} aria-label={L('عرض المكالمة كاملة', 'Open the call')} className="relative flex w-full items-center gap-4 text-start">
        <span className="chat-caller is-ringing m-1"><i /><i /><i /><Avatar person={c.other} size={56} /></span>
        <span className="min-w-0 flex-1"><b dir="auto" className="block truncate text-start text-[18px] font-black leading-snug">{c.other.display_name}</b><span className="flex items-center gap-1.5 text-[13.5px] text-white/80">{video ? <Video size={15} /> : <Phone size={14} />}{video ? L('مكالمة فيديو واردة', 'Incoming video call') : L('مكالمة صوتية واردة', 'Incoming voice call')}</span></span>
        <Maximize2 size={17} className="me-1 text-white/70" />
      </button>
      <div className="relative mt-3.5 flex gap-2.5">
        <button type="button" onClick={hangUp} className={`${btn} bg-[#d92f45]`}><PhoneOff size={20} />{L('رفض', 'Decline')}</button>
        <button type="button" onClick={() => guard(answerCall())} className={`${btn} chat-answer bg-[#2fbf71] text-[#04150b]`}>{video ? <Video size={21} /> : <Phone size={20} />}{L('رد', 'Answer')}</button>
      </div>
    </motion.section>
  );
}
function Pill({ c }) {
  const L = useText();
  const status = useStatus(c, L);
  return (
    <motion.div data-zord-call dir={L.dir} initial={{ y: -70, scale: 0.8, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -70, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className="on-dark fixed inset-x-2 z-[81] mx-auto flex max-w-[420px] items-center gap-3 rounded-full bg-[#1c191d] py-1.5 pe-1.5 ps-2 text-white shadow-2xl" style={{ top: 'calc(var(--header-offset) + 6px)' }}>
      <button type="button" onClick={() => shrink(false)} aria-label={L('تكبير المكالمة', 'Open call')} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-start">
        <Avatar person={c.other} size={38} />
        <span className="min-w-0 flex-1"><b dir="auto" className="block truncate text-start text-[14px]">{c.other.display_name}</b><span className="flex items-center gap-2 text-[12px] text-white/75">{status}{c.phase === 'live' && <Signal level={c.signal} L={L} />}</span></span>
        <Maximize2 size={17} />
      </button>
      {c.phase !== 'over' && <><button type="button" onClick={toggleMic} aria-pressed={!c.mic} aria-label={c.mic ? L('كتم الميكروفون', 'Mute') : L('تشغيل الميكروفون', 'Unmute')} className="grid h-11 w-11 place-items-center rounded-full">{c.mic ? <Mic size={18} /> : <MicOff size={18} />}</button>
      <button type="button" onClick={hangUp} aria-label={L('إنهاء المكالمة', 'End call')} className="grid h-11 w-11 place-items-center rounded-full bg-[#d92f45]"><PhoneOff size={18} /></button></>}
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
  const [emoji, setEmoji] = useState(false);
  const [quiet, setQuiet] = useState(false); // controls out of the way
  const guard = (p) => Promise.resolve(p).catch((e) => say(errorText(e, L.lang)));
  const live = c.phase === 'live';
  const talking = ['live', 'joining', 'calling'].includes(c.phase);
  const theirs = live && c.theirCam && c.remote?.getVideoTracks().length > 0;
  const mine = c.local && c.cam && c.phase !== 'over';
  const swapped = swap && theirs && mine;
  useVoice(live && !theirs ? c.remote : null, box);

  // While watching, the buttons leave after a few seconds and come back on touch.
  const idle = useRef(null);
  const wake = useCallback(() => { setQuiet(false); clearTimeout(idle.current); idle.current = setTimeout(() => setQuiet(true), 4500); }, []);
  useEffect(() => { if (!theirs) { clearTimeout(idle.current); setQuiet(false); return undefined; } wake(); return () => clearTimeout(idle.current); }, [theirs, wake]);
  const away = quiet && theirs && !emoji;
  const me = (cls) => <Stream key={c.tick} stream={c.local} muted mirror={c.facing === 'user'} className={cls} />;
  const inset = document.pictureInPictureEnabled && theirs && !swapped;
  const float = () => (document.pictureInPictureElement ? document.exitPictureInPicture() : big.current?.requestPictureInPicture())?.catch(() => {});

  return (
    <motion.div ref={box} data-zord-call data-zord-overlay dir={L.dir} role="dialog" aria-modal="true" aria-label={L(`مكالمة مع ${c.other.display_name}`, `Call with ${c.other.display_name}`)}
      initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      onPointerMove={(e) => { if (theirs && e.pointerType === 'mouse') wake(); }} onKeyDown={theirs ? wake : undefined}
      className={`chat-call on-dark fixed inset-0 z-[90] flex flex-col overflow-clip text-white ${live ? 'is-live' : ''} ${c.phase === 'over' ? 'is-over' : ''}`}>
      {!theirs && <div aria-hidden="true" className="chat-aura"><i /><i /><i /></div>}
      {!theirs && mine && ['calling', 'joining'].includes(c.phase) && <div className="absolute inset-0 opacity-45">{me('h-full w-full object-cover')}</div>}
      {theirs ? (
        <motion.div initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="absolute inset-0 bg-black" onClick={() => (away ? wake() : setQuiet(true))}>
          {swapped ? me('h-full w-full object-cover') : <Stream videoRef={big} stream={c.remote} muted className="h-full w-full object-contain" />}
        </motion.div>
      ) : null}

      <motion.header animate={{ y: away ? -90 : 0, opacity: away ? 0 : 1 }} className={`relative z-10 flex items-start p-3 ${theirs ? 'bg-gradient-to-b from-black/75 to-transparent pb-10' : ''}`} style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
        <div className="min-w-0 flex-1 px-2">{theirs && <><b dir="auto" className="block truncate text-start text-[17px]">{c.other.display_name}</b><span className="flex items-center gap-2 text-[13px] text-white/85">{status}<Signal level={c.signal} L={L} />{!c.theirMic && <MicOff size={14} aria-label={L('الميكروفون مكتوم عنده', 'Their microphone is off')} />}</span></>}</div>
        {inset && <button type="button" onClick={float} aria-label={L('نافذة عائمة', 'Floating window')} className="me-2 grid h-12 w-12 place-items-center rounded-full bg-white/[0.13]"><PictureInPicture2 size={19} /></button>}
        {talking && c.chat && <button type="button" onClick={() => { shrink(true); navigate(at(`/${c.chat}`)); }} aria-label={L('فتح المحادثة', 'Open the chat')} className="me-2 grid h-12 w-12 place-items-center rounded-full bg-white/[0.13]"><MessageCircle size={19} /></button>}
        {talking && <button type="button" onClick={() => shrink(true)} aria-label={L('تصغير المكالمة', 'Minimise call')} className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.13]"><Minimize2 size={19} /></button>}
      </motion.header>

      {!theirs && (
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-7 px-6 pb-28 text-center">
          <motion.span initial={{ scale: 0.3, rotate: -14 }} animate={{ scale: c.phase === 'over' ? 0.84 : 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 17 }} className={`chat-caller ${['ringing', 'calling', 'joining'].includes(c.phase) ? 'is-ringing' : ''}`}><i /><i /><i /><Avatar person={c.other} size={138} /></motion.span>
          <div><p dir="auto" className="text-[28px] font-black leading-tight">{c.other.display_name}</p>
            <AnimatePresence mode="wait"><motion.p key={c.phase + c.weak} aria-live="polite" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="mt-2 flex items-center justify-center gap-2.5 text-[16px] text-white/85">{status}{live && <Signal level={c.signal} L={L} />}</motion.p></AnimatePresence>
            {live && !c.theirMic && <p className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] text-white/80"><MicOff size={15} />{L('الميكروفون مكتوم عنده', 'Their microphone is off')}</p>}
            {live && c.signal === 1 && <p className="mt-3 text-[13.5px] text-white/80">{L('الشبكة ضعيفة، نقدّم الصوت على الصورة', 'Weak network: voice comes before picture')}</p>}</div>
        </div>
      )}
      <AnimatePresence>{mine && (theirs || live) && <Mine key="mine" c={c} area={box} L={L} onSwap={() => theirs && setSwap((v) => !v)}>{swapped ? <Stream stream={c.remote} muted className="pointer-events-none h-full w-full object-cover" /> : me('pointer-events-none h-full w-full object-cover')}</Mine>}</AnimatePresence>
      {c.screen && <p className="absolute inset-x-0 z-10 mx-auto w-fit rounded-full bg-black/60 px-4 py-2 text-[13px] font-bold" style={{ top: 'calc(var(--safe-top) + 72px)' }}>{L('شاشتك ظاهرة له الآن', 'They can see your screen')}</p>}
      {live && c.hushed && <button type="button" onClick={hearNow} className="absolute inset-x-0 z-20 mx-auto min-h-12 w-fit rounded-full bg-primary px-6 text-[15px] font-black text-primary-foreground" style={{ bottom: 'calc(var(--safe-bottom) + 118px)' }}>{L('اضغط لتسمع الصوت', 'Press to hear')}</button>}
      <Flying all={c.flying || []} />

      {c.phase !== 'over' && (
        <motion.footer initial={{ y: 120 }} animate={{ y: away ? 170 : 0 }} transition={{ type: 'spring', stiffness: 340, damping: 34 }} className={`absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-3 px-3 pt-12 ${theirs ? 'bg-gradient-to-t from-black/80 to-transparent' : ''}`} style={{ paddingBottom: 'calc(var(--safe-bottom) + 26px)' }}>
          <AnimatePresence>{emoji && live && <motion.div initial={{ opacity: 0, y: 18, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.85 }} transition={{ type: 'spring', stiffness: 480, damping: 30 }} className="flex rounded-full bg-black/60 px-2">{CALL_EMOJI.map((e) => <motion.button key={e} type="button" whileTap={{ scale: 1.5 }} onClick={() => { sendEmoji(e); wake(); }} aria-label={L(`أرسل ${e}`, `Send ${e}`)} className="grid h-12 w-12 place-items-center text-[25px]">{e}</motion.button>)}</motion.div>}</AnimatePresence>
          <div className="flex justify-center gap-2.5 sm:gap-4">
            <AnimatePresence initial={false}>
              {c.phase === 'ringing' ? [
                <Round key="no" label={L('رفض', 'Decline')} look="bg-[#d92f45] text-white" onClick={hangUp}><PhoneOff size={25} /></Round>,
                <span key="gap" className="w-24" />,
                <Round key="yes" ref={(el) => el?.focus({ preventScroll: true })} label={L('رد', 'Answer')} look="chat-answer bg-[#2fbf71] text-[#04150b]" onClick={() => guard(answerCall())}>{c.kind === 'video' ? <Video size={27} /> : <Phone size={25} />}</Round>,
              ] : [
                <Round key="mic" label={c.mic ? L('كتم الميكروفون', 'Mute') : L('تشغيل الميكروفون', 'Unmute')} aria-pressed={!c.mic} on={!c.mic} onClick={toggleMic}>{c.mic ? <Mic size={23} /> : <MicOff size={23} />}</Round>,
                !c.screen && <Round key="cam" label={c.cam ? L('إيقاف الكاميرا', 'Turn camera off') : L('تشغيل الكاميرا', 'Turn camera on')} aria-pressed={c.cam} on={!c.cam && c.kind === 'video'} onClick={() => guard(toggleCam())}>{c.cam ? <Video size={24} /> : <VideoOff size={24} />}</Round>,
                c.cam && !c.screen && !canShareScreen() && <Round key="flip" label={L('تبديل الكاميرا', 'Switch camera')} onClick={() => guard(flipCam())}><SwitchCamera size={23} /></Round>,
                live && canShareScreen() && <Round key="screen" label={c.screen ? L('إيقاف مشاركة الشاشة', 'Stop sharing') : L('مشاركة الشاشة', 'Share screen')} aria-pressed={c.screen} on={c.screen} onClick={() => guard(toggleScreen())}>{c.screen ? <MonitorOff size={23} /> : <MonitorUp size={23} />}</Round>,
                live && <Round key="emoji" label={L('إرسال تفاعل', 'Send a reaction')} aria-expanded={emoji} on={emoji} onClick={() => setEmoji(!emoji)}><Smile size={24} /></Round>,
                <Round key="end" label={L('إنهاء المكالمة', 'End call')} look="bg-[#d92f45] text-white" onClick={hangUp}><PhoneOff size={25} /></Round>,
              ].filter(Boolean)}
            </AnimatePresence>
          </div>
        </motion.footer>
      )}
    </motion.div>
  );
}
