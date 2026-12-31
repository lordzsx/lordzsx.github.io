import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { isBlocked } from '@/lib/contentFilter';
import { searchWorks } from '@/lib/chat/works';
import { Choice } from './Choice';
import { Row } from './WatchPick';
import { Busy, Empty, Failed, Sheet, field, useText } from './ui';

/** Find a title and send its card into the chat. */
export default function WorkPick({ open, onClose, onPick }) {
  const L = useText();
  const [q, setQ] = useState('');
  const [type, setType] = useState('anime');
  const [found, setFound] = useState(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  useEffect(() => { if (open) setQ(''); }, [open]);
  const ask = q.trim();
  useEffect(() => {
    setFound(null); setFailed(false);
    if (ask.length < 2) return undefined;
    const stop = new AbortController();
    const t = setTimeout(() => searchWorks(ask, stop.signal, type.toUpperCase()).then((r) => setFound(r.filter((w) => !isBlocked({ type, section: type, mal_id: w.work, title: w.title }))), () => { if (!stop.signal.aborted) setFailed(true); }), 350);
    return () => { clearTimeout(t); stop.abort(); };
  }, [ask, type, again]);
  const pick = (w) => { onClose(); onPick({ type, id: w.work, title: w.title, ...(w.cover ? { cover: w.cover } : {}) }); };
  return (
    <Sheet open={open} onClose={onClose} title={L('إرسال أنمي أو مانجا', 'Send an anime or manga')} tall>
      <div className="px-5">
        <div className="relative"><Search size={18} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-ink/50" /><input value={q} onChange={(e) => setQ(e.target.value)} type="text" inputMode="search" enterKeyHint="search" placeholder={L('ابحث بالاسم الإنجليزي', 'Search by name')} aria-label={L('ابحث عن عمل', 'Search for a title')} className={`${field} h-12 ps-11`} /></div>
        <Choice title={L('النوع', 'Kind')} value={type} onChange={setType} options={[['anime', L('أنمي', 'Anime')], ['manga', L('مانجا', 'Manga')]]} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        {ask.length < 2 ? null : failed ? <Failed onRetry={() => setAgain((n) => n + 1)} /> : !found ? <Busy /> : !found.length ? <Empty title={L('لا نتائج', 'Nothing found')} />
          : found.map((w) => <button key={w.work} type="button" onClick={() => pick(w)} className="w-full rounded-xl text-start hover:bg-ink/[0.05] active:bg-ink/[0.08]"><Row w={w} /></button>)}
      </div>
    </Sheet>
  );
}
