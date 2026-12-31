import { useEffect, useRef, useState } from 'react';
import { FileText, Plus, Send, X } from 'lucide-react';
import { fileSize } from '@/lib/chat/format';
import { MAX_BYTES } from '@/lib/chat/media';
import { enterToSend } from '@/lib/enterToSend';
import { Sheet, field, useText } from './ui';

const isPicture = (f) => f.type.startsWith('image/');
const isClip = (f) => f.type.startsWith('video/');
export const MOST = 10;

/** What is about to be sent: look, leave something out, add words. `files` is null when closed. */
export default function Tray({ files, onChange, onSend, onClose }) {
  const L = useText();
  const [at, setAt] = useState(0);
  const [words, setWords] = useState('');
  const [links, setLinks] = useState(() => new Map());
  const more = useRef(null);
  const open = !!files?.length;
  useEffect(() => { if (!open) { setWords(''); setAt(0); } }, [open]);
  useEffect(() => {
    const made = new Map((files || []).filter((f) => isPicture(f) || isClip(f)).map((f) => [f, URL.createObjectURL(f)]));
    setLinks(made);
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  const list = files || [];
  const now = list[Math.min(at, list.length - 1)];
  const seen = list.some((f) => isPicture(f) || isClip(f));
  const go = () => { onSend(list, words.trim()); onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title={list.length > 1 ? L(`إرسال ${list.length} ملفات`, `Send ${list.length} files`) : L('إرسال', 'Send')} tall={seen}>
      {now && <>
        <div className={`grid min-h-0 place-items-center px-5 ${seen ? 'flex-1' : 'py-4'}`}>
          {links.get(now) ? (isPicture(now) ? <img src={links.get(now)} alt="" className="max-h-full max-w-full rounded-2xl object-contain" /> : <video key={links.get(now)} src={links.get(now)} controls playsInline className="max-h-full max-w-full rounded-2xl bg-black" />)
            : <div className="flex w-full items-center gap-4 rounded-2xl bg-ink/[0.06] p-4"><FileText size={30} className="shrink-0 text-primary" /><span className="min-w-0 flex-1"><b className="block truncate text-[15px]"><bdi>{now.name}</bdi></b><span className="block text-[13px] text-muted-foreground"><bdi dir="ltr">{fileSize(now.size)}</bdi></span>{now.size > MAX_BYTES && <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">{L('كبير، فينتقل مباشرة بين الجهازين. ابقيا في المحادثة حتى يصل.', 'Large, so it goes straight between the two devices. Both stay in the chat until it arrives.')}</span>}</span></div>}
        </div>
        <ul className="flex shrink-0 gap-2 overflow-x-auto px-5 py-3">
          {list.map((f, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className="relative shrink-0">
              <button type="button" onClick={() => setAt(i)} aria-label={f.name} aria-current={f === now} className={`grid h-16 w-16 place-items-center overflow-hidden rounded-xl bg-ink/[0.08] ${f === now ? 'ring-2 ring-primary' : ''}`}>
                {links.get(f) ? (isPicture(f) ? <img src={links.get(f)} alt="" className="h-full w-full object-cover" /> : <video src={links.get(f)} muted className="h-full w-full object-cover" />) : <FileText size={22} />}
              </button>
              <button type="button" onClick={() => onChange(list.filter((x) => x !== f))} aria-label={L(`استبعاد ${f.name}`, `Leave out ${f.name}`)} className="absolute -end-1.5 -top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black text-white ring-1 ring-white/30"><X size={14} /></button>
            </li>
          ))}
          {list.length < MOST && <li><input ref={more} type="file" multiple hidden onChange={(e) => { onChange([...list, ...Array.from(e.target.files)].slice(0, MOST)); e.target.value = ''; }} /><button type="button" onClick={() => more.current.click()} aria-label={L('إضافة المزيد', 'Add more')} className="grid h-16 w-16 place-items-center rounded-xl border-2 border-dashed border-ink/25 text-ink/60"><Plus size={22} /></button></li>}
        </ul>
        <div className="flex shrink-0 items-center gap-2 px-5 pb-4">
          {seen && <input value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={enterToSend(go)} dir="auto" maxLength={1000} placeholder={L('أضف تعليقا', 'Add a caption')} aria-label={L('أضف تعليقا', 'Add a caption')} className={`${field} h-12 !rounded-full`} />}
          <button type="button" onClick={go} aria-label={L('إرسال الملفات', 'Send files')} className={`${seen ? 'w-12' : 'flex-1'} grid h-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground active:scale-95`}><Send size={19} className="rtl:-scale-x-100" /></button>
        </div>
      </>}
    </Sheet>
  );
}
