import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Check, Clapperboard, EyeOff, FileText, Image, Mic, MonitorPlay, Pencil, Reply, Send, Smile, Trash2, X, Paperclip } from 'lucide-react';
import { draftOf, setDraft } from '@/lib/chat/extras';
import { clock } from '@/lib/chat/format';
import { recordVoice } from '@/lib/chat/media';
import { textDir } from '@/lib/chat/rich';
import { enterToSend } from '@/lib/enterToSend';
import { quoteText } from './Bubble';
import { iconBtn, useText, useTry } from './ui';

const hasMouse = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

import MediaPanel from './MediaPanel';

export default function Composer({ chat, editing, onDropEdit, textOnly, reply, replyName, onDropReply, onType, onText, onFiles, onSend, onSound, onWatch, onWork }) {
  const L = useText();
  const [text, setText] = useState(() => editing?.body || draftOf(chat));
  const [rec, setRec] = useState(null); // { secs, levels }
  const [panel, setPanel] = useState(''); // '' | 'more' | 'emoji'
  const [mouse] = useState(hasMouse);
  const recorder = useRef(null);
  const area = useRef(null);
  const media = useRef(null); const camera = useRef(null); const files = useRef(null);
  const [run, busy] = useTry();
  useEffect(() => { if (!editing) setDraft(chat, text); }, [chat, text, editing]);
  useEffect(() => { if (editing) { const el = area.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); } }, [editing]);
  useEffect(() => { if (mouse && !editing) area.current?.focus({ preventScroll: true }); }, [chat, mouse, editing]);
  useEffect(() => () => recorder.current?.cancel(), []);
  useLayoutEffect(() => { const el = area.current; if (el) { el.style.height = '0'; el.style.height = `${Math.min(150, el.scrollHeight + 2)}px`; } }, [text, rec]);

  const submit = () => { const body = text.trim(); if (!body) return; if (!editing) setDraft(chat, ''); setPanel(''); onText(body.slice(0, 4000)); setText(''); area.current?.focus(); };
  /** Put something where the writing is, or around what is marked. */
  const insert = (before, after = '', quiet = false) => {
    const el = area.current;
    const from = el?.selectionStart ?? text.length; const to = el?.selectionEnd ?? text.length;
    setText((text.slice(0, from) + before + text.slice(from, to) + after + text.slice(to)).slice(0, 4000));
    requestAnimationFrame(() => { if (!quiet) el?.focus({ preventScroll: true }); el?.setSelectionRange(from + before.length, to + before.length); });
  };
  const hide = () => {
    setPanel('');
    const el = area.current;
    if (text.trim() && el && el.selectionStart === el.selectionEnd) { setText(`||${text.trim()}||`); el.focus(); } else insert('||', '||');
  };
  const start = () => run(async () => {
    setPanel('');
    recorder.current = await recordVoice((secs, level) => { setRec((r) => ({ secs, levels: [...(r?.levels || []), level].slice(-46) })); if (secs >= 300) finish(); });
    setRec({ secs: 0, levels: [] });
  });
  const finish = async () => { const r = recorder.current; if (!r) return; recorder.current = null; const sound = await r.finish(); setRec(null); if (sound.dur >= 0.6) onSound(sound); };
  const cancel = () => { recorder.current?.cancel(); recorder.current = null; setRec(null); };
  const paste = (e) => { const got = [...(e.clipboardData?.files || [])]; if (got.length && !textOnly) { e.preventDefault(); onFiles(got); } };
  const picked = (e) => { const got = [...e.target.files]; e.target.value = ''; setPanel(''); if (got.length) onFiles(got); };
  const tools = [
    { Icon: Image, label: L('صور ومقاطع', 'Photos and clips'), hue: 262, run: () => media.current.click() },
    !mouse && { Icon: Camera, label: L('الكاميرا', 'Camera'), hue: 350, run: () => camera.current.click() },
    { Icon: FileText, label: L('ملف', 'File'), hue: 205, run: () => files.current.click() },
    onWatch && { Icon: MonitorPlay, label: L('المشاهدة معا', 'Watch together'), hue: 18, run: () => { setPanel(''); onWatch(); } },
    { Icon: Clapperboard, label: L('أنمي أو مانجا', 'Anime or manga'), hue: 142, run: () => { setPanel(''); onWork(); } },
    { Icon: EyeOff, label: L('نص مخفي', 'Hidden text'), hue: 38, run: hide },
  ].filter(Boolean);

  return (
    <div className="relative z-[3] shrink-0 px-2 pt-1.5" style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}>
      <AnimatePresence initial={false}>
        {editing && <Strip key="edit" Icon={Pencil} title={L('تعديل الرسالة', 'Editing the message')} text={editing.body} onDrop={onDropEdit} label={L('إلغاء التعديل', 'Cancel editing')} />}
        {reply && <Strip key="reply" Icon={Reply} title={replyName} text={quoteText(reply, L)} onDrop={onDropReply} label={L('إلغاء الرد', 'Cancel reply')} />}
        {panel === 'more' && !rec && (
          <motion.ul key="more" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }} className="grid grid-cols-3 overflow-hidden sm:grid-cols-6">
            {tools.map(({ Icon, label, hue, run: act }) => (
              <li key={label}><button type="button" onClick={act} className="flex w-full flex-col items-center gap-2 rounded-2xl py-3 text-[12.5px] font-bold active:bg-ink/[0.07]">
                <span className="grid h-[52px] w-[52px] place-items-center rounded-full text-white" style={{ background: `hsl(${hue} 58% 42%)` }}><Icon size={22} /></span>{label}
              </button></li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      <input ref={media} type="file" accept="image/*,video/*" multiple hidden data-pick="media" onChange={picked} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={picked} />
      <input ref={files} type="file" multiple hidden data-pick="files" onChange={picked} />
      {rec ? (
        <div className="flex items-center gap-2">
          <button type="button" onClick={cancel} aria-label={L('إلغاء التسجيل', 'Cancel recording')} className={iconBtn}><Trash2 size={20} /></button>
          <div dir="ltr" className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-ink/[0.08] px-4" role="status" aria-label={L('يسجل الآن', 'Recording')}>
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-primary" />
            <span className="w-11 shrink-0 text-[14.5px] font-bold tabular-nums">{clock(rec.secs)}</span>
            <span aria-hidden="true" className="flex h-7 min-w-0 flex-1 items-center justify-end gap-[2px] overflow-hidden">{rec.levels.map((v, i) => <i key={i} className="w-[3px] shrink-0 rounded-full bg-primary" style={{ height: `${Math.max(10, Math.min(100, v * 420))}%` }} />)}</span>
          </div>
          <button type="button" onClick={finish} aria-label={L('إرسال التسجيل', 'Send recording')} className="chat-send"><Send size={19} className="rtl:-scale-x-100" /></button>
        </div>
      ) : (
        <div className="flex items-end gap-1.5">
          <div className="chat-write">
            <button type="button" onClick={() => { area.current?.blur(); setPanel(panel === 'emoji' ? '' : 'emoji'); }} aria-expanded={panel === 'emoji'} aria-label={L('الإيموجي والملصقات', 'Emoji and stickers')} className="chat-tool"><Smile size={22} className={panel === 'emoji' ? 'text-primary' : ''} /></button>
            <textarea id="chat-compose" ref={area} rows={1} value={text} dir={text ? textDir(text, L.dir) : L.dir} maxLength={4000} onPaste={paste} onFocus={() => { if (!mouse) setPanel(''); }} onChange={(e) => { setText(e.target.value); onType(); }} onKeyDown={enterToSend(submit)}
              placeholder={L('اكتب رسالة', 'Message')} aria-label={L('اكتب رسالة', 'Message')} className='' />
            {!textOnly && !editing && <button type="button" onClick={() => setPanel(panel === 'more' ? '' : 'more')} aria-expanded={panel === 'more'} aria-label={L('إضافة إلى الرسالة', 'Add to the message')} className="chat-tool"><Paperclip size={21} className={panel === 'more' ? 'text-primary' : ''} /></button>}
            {!textOnly && !editing && !text && <button type="button" onClick={() => camera.current.click()} aria-label={L('الكاميرا', 'Camera')} className="chat-tool"><Camera size={21} /></button>}
          </div>
          {text.trim() || textOnly || editing
            ? <button key="send" type="button" onClick={submit} onPointerDown={(e) => e.preventDefault()} disabled={!text.trim()} aria-label={L('إرسال', 'Send')} className="chat-send chat-react">{editing ? <Check size={21} /> : <Send size={19} className="rtl:-scale-x-100" />}</button>
            : <button key="mic" type="button" onClick={start} disabled={busy} aria-label={L('تسجيل رسالة صوتية', 'Record a voice message')} className="chat-send is-mic"><Mic size={21} /></button>}
        </div>
      )}
      {panel === 'emoji' && !rec && <MediaPanel onBackspace={() => setText((now) => {
        // One press removes one whole emoji, however many code points it is made of.
        const parts = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(now)].map((p) => p.segment) : Array.from(now);
        return parts.slice(0, -1).join('');
      })} onClose={() => setPanel('')} onSend={textOnly || editing ? () => {} : onSend} onEmoji={(e) => { insert(e, '', !mouse); }} />}
    </div>
  );
}
function Strip({ Icon, title, text, onDrop, label }) {
  return (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.16 }} className="overflow-hidden">
      <div className="mb-1.5 flex items-center gap-3 rounded-2xl bg-ink/[0.07] ps-3.5">
        <Icon size={18} className="shrink-0 text-primary rtl:[&.lucide-reply]:-scale-x-100" />
        <div className="min-w-0 flex-1 py-2 text-[13px] leading-snug"><b dir="auto" className="block truncate text-start text-primary">{title}</b><span dir="auto" className="block truncate text-start text-muted-foreground">{text}</span></div>
        <button type="button" onClick={onDrop} aria-label={label} className={iconBtn}><X size={18} /></button>
      </div>
    </motion.div>
  );
}
