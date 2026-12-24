import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import * as api from '@/lib/social/api';
import { clock } from '@/lib/social/format';
import { useText, useTry } from './ui';

let playing = null; // one voice at a time
/** A voice message: its real waveform is the seek bar. */
export default function VoiceNote({ item }) {
  const L = useText();
  const audio = useRef(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [fast, setFast] = useState(false);
  const [run] = useTry();
  useEffect(() => () => { audio.current?.pause(); if (playing === audio.current) playing = null; }, []);
  const ready = async () => {
    if (audio.current) return audio.current;
    const a = new Audio(await api.fileUrl(item.path));
    a.ontimeupdate = () => setAt(a.currentTime);
    a.onplay = () => setOn(true);
    a.onpause = () => setOn(false);
    a.onended = () => { setOn(false); setAt(0); a.currentTime = 0; };
    audio.current = a;
    return a;
  };
  const toggle = () => run(async () => {
    const a = await ready();
    if (!a.paused) { a.pause(); return; }
    if (playing && playing !== a) playing.pause();
    playing = a;
    await a.play();
  });
  const seek = (e) => run(async () => {
    const r = e.currentTarget.getBoundingClientRect();
    const a = await ready();
    a.currentTime = Math.max(0, Math.min(0.99, (e.clientX - r.left) / r.width)) * item.dur; // sound runs left to right
    setAt(a.currentTime);
  });
  const speed = () => { const next = !fast; setFast(next); if (audio.current) audio.current.playbackRate = next ? 1.5 : 1; };
  const done = at / (item.dur || 1);
  return (
    <div dir="ltr" className="flex items-center gap-2.5 py-0.5">
      <button type="button" onClick={toggle} aria-label={on ? L('إيقاف', 'Pause') : L('تشغيل الرسالة الصوتية', 'Play voice message')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/25">{on ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-px" />}</button>
      <div onClick={seek} className="flex h-9 w-[150px] cursor-pointer items-center gap-[1.5px]" aria-hidden="true">
        {(item.bars || []).slice(0, 40).map((h, i, all) => <span key={i} className="flex-1 rounded-full bg-current" style={{ height: `${Math.max(12, Math.min(1, Number(h) || 0) * 100)}%`, opacity: i / all.length < done ? 1 : 0.4 }} />)}
      </div>
      <button type="button" onClick={speed} aria-label={L('سرعة التشغيل', 'Playback speed')} className="min-w-9 text-[12px] font-bold tabular-nums">{on || at ? (fast ? '1.5×' : clock(at)) : clock(item.dur)}</button>
    </div>
  );
}
