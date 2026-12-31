import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { clock } from '@/lib/chat/format';
import { useText, useTry } from './ui';

// One sound for every voice message: only one plays at a time, and a phone that
// let the first one play lets the next follow it.
let sound = null;
let owner = null; // the note that has it: { draw, end }
const plays = new WeakMap(); // element → play it
const SPEEDS = [1, 1.5, 2];
const KEY = 'zord_voice_speed';
let speed = (() => { try { const n = Number(localStorage.getItem(KEY)); return SPEEDS.includes(n) ? n : 1; } catch { return 1; } })();
function theSound() {
  if (sound) return sound;
  sound = new Audio();
  sound.ontimeupdate = () => owner?.draw({ at: sound.currentTime });
  sound.onplay = () => owner?.draw({ on: true });
  sound.onpause = () => owner?.draw({ on: false });
  sound.onended = () => owner?.end();
  return sound;
}

/** A voice message: its real waveform is the seek bar, and the one after it follows. */
export default function VoiceNote({ item }) {
  const L = useText();
  const el = useRef(null);
  const [{ on, at }, setNow] = useState({ on: false, at: 0 });
  const [rate, setRate] = useState(speed);
  const place = useRef(0);
  const mine = useRef(null);
  const [run] = useTry();
  mine.current ||= {
    draw: (n) => { if (n.at !== undefined) place.current = n.at; setNow((was) => ({ ...was, ...n })); },
    end: () => {
      mine.current.draw({ on: false, at: 0 });
      const next = el.current?.closest('[data-row]')?.nextElementSibling?.querySelector('[data-voice]');
      if (next) plays.get(next)?.();
    },
  };
  const play = async (from = place.current) => {
    const a = theSound();
    if (owner !== mine.current) {
      a.pause(); owner?.draw({ on: false });
      owner = mine.current;
      const url = await api.fileUrl(item.path);
      if (owner !== mine.current) return; // another was pressed meanwhile
      a.src = url;
    }
    if (from || a.ended) a.currentTime = from;
    a.defaultPlaybackRate = speed; a.playbackRate = speed;
    setRate(speed);
    await a.play().catch((e) => { if (e.name !== 'AbortError') throw e; });
  };
  const latest = useRef(play); latest.current = play;
  useEffect(() => {
    const me = mine.current;
    plays.set(el.current, () => latest.current(0).catch(() => {}));
    return () => { if (owner === me) { owner = null; sound.pause(); } };
  }, []);
  const toggle = () => { if (on) sound.pause(); else run(() => play()); };
  const seek = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const to = Math.max(0, Math.min(0.99, (e.clientX - r.left) / r.width)) * item.dur; // sound runs left to right
    mine.current.draw({ at: to });
    if (owner === mine.current) sound.currentTime = to; else run(() => play(to));
  };
  const faster = () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; setRate(speed);
    try { localStorage.setItem(KEY, String(speed)); } catch { /* for this visit only */ }
    if (owner === mine.current) sound.playbackRate = speed;
  };
  const done = at / (item.dur || 1);
  const started = on || at > 0;
  return (
    <div ref={el} data-voice dir="ltr" className="flex items-center gap-2.5 py-0.5">
      <button type="button" onClick={toggle} aria-label={on ? L('إيقاف', 'Pause') : L('تشغيل الرسالة الصوتية', 'Play voice message')} className="chat-tile grid h-11 w-11 shrink-0 place-items-center !rounded-full active:scale-95">{on ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="translate-x-px" />}</button>
      <div onClick={seek} className="flex h-9 w-[142px] cursor-pointer items-center gap-[1.5px]" aria-hidden="true">
        {(item.bars || []).slice(0, 40).map((h, i, all) => <span key={i} className="flex-1 rounded-full bg-current transition-opacity" style={{ height: `${Math.max(12, Math.min(1, Number(h) || 0) * 100)}%`, opacity: i / all.length < done ? 1 : 0.4 }} />)}
      </div>
      <span className="flex w-[42px] shrink-0 flex-col items-center text-[12px] font-bold tabular-nums">
        {clock(started ? at : item.dur)}
        {started && <button type="button" onClick={faster} aria-label={L(`سرعة التشغيل ${rate}`, `Playback speed ${rate}`)} className="chat-tile mt-0.5 min-h-6 w-full !rounded-full text-[11.5px] font-black">{rate}×</button>}
      </span>
    </div>
  );
}
