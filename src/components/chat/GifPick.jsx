import { useEffect, useState } from 'react';
import { Busy, Sheet, field, useText } from './ui';

// A web key is meant to ship inside the page.
const KEY = 'Ogy87Y32NgOO5FbPx2ffTmcaCcDAmB4W';

/** GIFs from GIPHY: trending at first, then whatever is searched for. */
export default function GifPick({ open, onClose, onPick }) {
  const L = useText();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const stop = new AbortController();
    setRows(null); setFailed(false);
    const t = setTimeout(() => {
      const words = q.trim();
      fetch(`https://api.giphy.com/v1/gifs/${words ? 'search' : 'trending'}?api_key=${KEY}&limit=30&rating=pg&lang=ar${words ? `&q=${encodeURIComponent(words)}` : ''}`, { signal: stop.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('busy'))))
        .then((j) => setRows(j.data))
        .catch((e) => { if (e.name !== 'AbortError') setFailed(true); });
    }, 350);
    return () => { clearTimeout(t); stop.abort(); };
  }, [open, q]);
  const pick = async (g) => {
    setSending(true);
    try {
      const blob = await (await fetch(g.images.downsized.url || g.images.original.url)).blob();
      onClose(); onPick(new File([blob], `${g.id}.gif`, { type: 'image/gif' }));
    } catch { setFailed(true); } finally { setSending(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="GIF" tall>
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
        <input value={q} onChange={(e) => setQ(e.target.value)} dir="auto" placeholder={L('ابحث في صور GIF...', 'Search GIFs...')} aria-label={L('ابحث في صور GIF', 'Search GIFs')} className={`${field} h-12 shrink-0`} />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {failed ? <p className="py-6 text-center text-[13.5px] text-muted-foreground">{L('تعذر التحميل، حاول مرة أخرى', 'Could not load, try again')}</p> : !rows || sending ? <Busy className="py-8" />
            : <div className="columns-2 gap-2 sm:columns-3">{rows.map((g) => <button key={g.id} type="button" onClick={() => pick(g)} aria-label={g.title || 'GIF'} className="mb-2 block w-full overflow-hidden rounded-xl"><video src={g.images.fixed_width_small.mp4} autoPlay loop muted playsInline preload="metadata" className="w-full" /></button>)}</div>}
        </div>
        <p className="shrink-0 text-center text-[11px] text-muted-foreground" dir="ltr">Powered by GIPHY</p>
      </div>
    </Sheet>
  );
}
