import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Mic, MicOff, Minimize2, Phone, PhoneOff, SwitchCamera, Video, VideoOff } from 'lucide-react';
import { STANDALONE } from '@/lib/social/base';
import { answerCall, flipCam, hangUp, shrink, toggleCam, toggleMic, useCall } from '@/lib/social/call';
import { clock, errorText } from '@/lib/social/format';
import { Avatar, say, useText } from './ui';

function Stream({ stream, muted, className, mirror, style }) {
  const el = useRef(null);
  useEffect(() => { const v = el.current; if (v && v.srcObject !== stream) { v.srcObject = stream || null; v.play?.().catch(() => {}); } });
  return <video ref={el} autoPlay playsInline muted={muted} className={className} style={{ ...style, ...(mirror ? { transform: 'scaleX(-1)' } : {}) }} />;
}
function Timer({ since }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return <span className="tabular-nums">{clock((Date.now() - since) / 1000)}</span>;
}

/** Ringing, talking and ended, over whatever page is open. */
export default function CallScreen() {
  const L = useText();
  const c = useCall();
  if (c.phase === 'idle' || !c.other) return null;
  const guard = (p) => Promise.resolve(p).catch((e) => say(errorText(e, L.lang)));
  const over = { declined: L('رفض المكالمة', 'Declined'), no_answer: L('لم يُجب', 'No answer'), lost: L('انقطع الاتصال', 'Connection lost'), elsewhere: L('أُجيب من جهاز آخر', 'Answered on another device') }[c.ended] || L('انتهت المكالمة', 'Call ended');
  const status = c.phase === 'ringing' ? (c.kind === 'video' ? L('يتصل بك بالفيديو', 'is video calling you') : L('يتصل بك', 'is calling you'))
    : c.phase === 'calling' ? L('يرن…', 'Ringing…') : c.phase === 'joining' ? L('جارٍ الوصل…', 'Connecting…')
    : c.phase === 'over' ? over : c.weak ? L('الاتصال ضعيف، نعيد الوصل…', 'Weak connection, reconnecting…') : <Timer since={c.since} />;
  const theirVideo = c.phase === 'live' && c.theirCam && c.remote?.getVideoTracks().length > 0;
  const round = 'grid h-[60px] w-[60px] place-items-center rounded-full transition-transform active:scale-95';
  const sound = <Stream stream={c.remote} muted={false} className="hidden" />;

  if (c.small && ['live', 'joining', 'calling'].includes(c.phase)) {
    return createPortal(
      <div data-zord-call dir={L.dir} className="fixed inset-x-2 z-[81] mx-auto flex max-w-[420px] items-center gap-3 rounded-2xl border border-white/[0.14] bg-[#161417] py-1.5 pe-1.5 ps-3 text-white shadow-2xl" style={{ top: STANDALONE ? 'calc(var(--safe-top) + 6px)' : 'calc(var(--header-offset) + 6px)' }}>
        {sound}
        <Avatar person={c.other} size={36} />
        <span className="min-w-0 flex-1"><b dir="auto" className="block truncate text-start text-[14px]">{c.other.display_name}</b><span className="text-[12px] text-white/70">{status}</span></span>
        <button type="button" onClick={() => shrink(false)} aria-label={L('تكبير المكالمة', 'Open call')} className="grid h-11 w-11 place-items-center"><Maximize2 size={18} /></button>
        <button type="button" onClick={hangUp} aria-label={L('إنهاء المكالمة', 'End call')} className="grid h-11 w-11 place-items-center rounded-full bg-[#d92f45]"><PhoneOff size={18} /></button>
      </div>, document.body);
  }
  return createPortal(
    <div data-zord-call data-zord-overlay dir={L.dir} role="dialog" aria-modal="true" aria-label={L(`مكالمة مع ${c.other.display_name}`, `Call with ${c.other.display_name}`)} className="fixed inset-0 z-[90] flex flex-col bg-[#0c0b0d] text-white">
      {theirVideo ? <Stream stream={c.remote} muted={false} className="absolute inset-0 h-full w-full bg-black object-contain" /> : c.remote && sound}
      <header className={`relative z-10 flex items-start p-3 ${theirVideo ? 'bg-gradient-to-b from-black/75 to-transparent pb-10' : ''}`} style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
        <div className="min-w-0 flex-1 px-2">{theirVideo && <><b dir="auto" className="block truncate text-start text-[16px]">{c.other.display_name}</b><span className="text-[13px] text-white/80">{status}</span></>}</div>
        {['live', 'joining', 'calling'].includes(c.phase) && <button type="button" onClick={() => shrink(true)} aria-label={L('تصغير المكالمة', 'Minimise call')} className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.1]"><Minimize2 size={19} /></button>}
      </header>
      {!theirVideo && (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 pb-10 text-center">
          <span className={['ringing', 'calling'].includes(c.phase) ? 'social-ring' : ''}><Avatar person={c.other} size={132} /></span>
          <div><p dir="auto" className="text-[25px] font-black">{c.other.display_name}</p><p aria-live="polite" className="mt-1 text-[15px] text-white/75">{status}</p>
            {c.phase === 'live' && !c.theirMic && <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-white/70"><MicOff size={14} />{L('كتم الميكروفون', 'Microphone is off')}</p>}</div>
        </div>
      )}
      {c.local && c.cam && c.phase !== 'over' && <Stream key={c.tick} stream={c.local} muted mirror className="absolute z-10 h-[168px] w-[118px] rounded-2xl bg-black object-cover shadow-2xl end-3" style={{ top: 'calc(var(--safe-top) + 72px)' }} />}
      {c.phase !== 'over' && (
        <footer className="absolute inset-x-0 bottom-0 z-10 flex justify-center gap-4 bg-gradient-to-t from-black/80 to-transparent px-4 pt-12" style={{ paddingBottom: 'calc(var(--safe-bottom) + 28px)' }}>
          {c.phase === 'ringing' ? <>
            <button type="button" onClick={hangUp} aria-label={L('رفض', 'Decline')} className={`${round} bg-[#d92f45]`}><PhoneOff size={24} /></button>
            <span className="w-16" />
            <button type="button" autoFocus onClick={() => guard(answerCall())} aria-label={L('رد', 'Answer')} className={`${round} bg-white text-black`}>{c.kind === 'video' ? <Video size={26} /> : <Phone size={24} />}</button>
          </> : <>
            <button type="button" onClick={toggleMic} aria-pressed={!c.mic} aria-label={c.mic ? L('كتم الميكروفون', 'Mute') : L('تشغيل الميكروفون', 'Unmute')} className={`${round} ${c.mic ? 'bg-white/[0.16]' : 'bg-white text-black'}`}>{c.mic ? <Mic size={23} /> : <MicOff size={23} />}</button>
            <button type="button" onClick={() => guard(toggleCam())} aria-pressed={c.cam} aria-label={c.cam ? L('إيقاف الكاميرا', 'Turn camera off') : L('تشغيل الكاميرا', 'Turn camera on')} className={`${round} ${c.cam ? 'bg-white/[0.16]' : 'bg-white text-black'}`}>{c.cam ? <Video size={24} /> : <VideoOff size={24} />}</button>
            {c.cam && <button type="button" onClick={() => guard(flipCam())} aria-label={L('تبديل الكاميرا', 'Switch camera')} className={`${round} bg-white/[0.16]`}><SwitchCamera size={23} /></button>}
            <button type="button" onClick={hangUp} aria-label={L('إنهاء المكالمة', 'End call')} className={`${round} bg-[#d92f45]`}><PhoneOff size={24} /></button>
          </>}
        </footer>
      )}
    </div>, document.body);
}
