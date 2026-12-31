import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { enterToSend } from '@/lib/enterToSend';
import { iconBtn, useText } from './ui';

/** Search inside one chat, in place of its head. Newest first; the arrows walk older and newer. */
export default function FindBar({ chat, onShow, onClose }) {
  const L = useText();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const [now, setNow] = useState(0);
  const show = useRef(onShow); show.current = onShow;
  const ask = q.trim();
  useEffect(() => {
    setHits(null);
    if (ask.length < 2) return undefined;
    let live = true;
    const t = setTimeout(() => api.findMessages(ask, [chat], 60).then((r) => { if (!live) return; setHits(r); setNow(0); if (r[0]) show.current(r[0].id, r[0].created_at); }, () => live && setHits([])), 280);
    return () => { live = false; clearTimeout(t); };
  }, [ask, chat]);
  const move = (n) => { const next = Math.max(0, Math.min((hits?.length || 1) - 1, n)); if (!hits?.[next]) return; setNow(next); onShow(hits[next].id, hits[next].created_at); };
  return (
    <header className="chat-head">
      <button type="button" onClick={onClose} aria-label={L('إغلاق البحث', 'Close search')} className={iconBtn}><ArrowRight size={21} className="ltr:rotate-180" /></button>
      <input autoFocus type="text" inputMode="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={enterToSend(() => move(now + 1))} placeholder={L('ابحث في المحادثة', 'Search this chat')} aria-label={L('ابحث في المحادثة', 'Search this chat')} className="h-11 min-w-0 flex-1 bg-transparent px-1 text-[16px] outline-none placeholder:text-muted-foreground" />
      {hits && <span aria-live="polite" className="shrink-0 px-1 text-[13px] tabular-nums text-muted-foreground">{hits.length ? <bdi dir="ltr">{now + 1} / {hits.length}</bdi> : L('لا نتائج', 'None')}</span>}
      <button type="button" disabled={!hits || now >= hits.length - 1} onClick={() => move(now + 1)} aria-label={L('نتيجة أقدم', 'Older result')} className={iconBtn}><ChevronUp size={21} /></button>
      <button type="button" disabled={!hits || now < 1} onClick={() => move(now - 1)} aria-label={L('نتيجة أحدث', 'Newer result')} className={iconBtn}><ChevronDown size={21} /></button>
    </header>
  );
}
