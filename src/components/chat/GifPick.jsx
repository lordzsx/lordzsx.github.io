import { useEffect, useRef, useState } from 'react';
import ItemBar from './ItemBar';
import { Busy, field, useHold, useText } from './ui';

// A web key is meant to ship inside the page.
const KEY = 'Ogy87Y32NgOO5FbPx2ffTmcaCcDAmB4W';
const STORE = 'zord-gifs';
const read = () => { try { return JSON.parse(localStorage.getItem(STORE)) || { recent: [], saved: [] }; } catch { return { recent: [], saved: [] }; } };

/** GIFs from GIPHY, page after page, plus the ones used lately and the ones kept under a name. */
export default function GifPick({ onPick }) {
  const L = useText();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState({ q: '', at: 0 });
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [mine, setMine] = useState(read);
  const more = useRef(true);
  const [acting, setActing] = useState(null);
  const [sending, setSending] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => { more.current = true; setRows([]); setPage({ q: q.trim(), at: 0 }); }, 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const stop = new AbortController();
    setBusy(true); setFailed(false);
    fetch(`https://api.giphy.com/v1/gifs/${page.q ? 'search' : 'trending'}?api_key=${KEY}&limit=30&offset=${page.at}&rating=pg&lang=ar${page.q ? `&q=${encodeURIComponent(page.q)}` : ''}`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('busy'))))
      .then((j) => {
        more.current = j.data.length > 0;
        const got = j.data.map((g) => ({ id: g.id, name: g.title || 'GIF', small: g.images.fixed_width_small.mp4, full: g.images.downsized.url || g.images.original.url }));
        setRows((now) => [...now, ...got.filter((g) => !now.some((n) => n.id === g.id))]); setBusy(false);
      })
      .catch((e) => { if (e.name !== 'AbortError') { setFailed(true); setBusy(false); } });
    return () => stop.abort();
  }, [page]);
  const keep = (next) => { setMine(next); try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* storage full or off: the list lasts until the panel closes */ } };
  const toggle = (g) => keep({ ...mine, saved: mine.saved.some((s) => s.id === g.id) ? mine.saved.filter((s) => s.id !== g.id) : [{ ...g, name: q.trim() || g.name }, ...mine.saved] });
  const send = async (g) => {
    if (lock.current) return;
    lock.current = true; setSending(g.id); setFailed(false);
    try {
      const res = await fetch(g.full);
      if (!res.ok) throw new Error('gone');
      keep({ ...mine, recent: [g, ...mine.recent.filter((r) => r.id !== g.id)].slice(0, 30) });
      onPick(new File([await res.blob()], `${g.id}.gif`, { type: 'image/gif' }));
    } catch { setFailed(true); } finally { lock.current = false; setSending(''); }
  };
  const shown = tab === 'all' ? rows : mine[tab].filter((g) => !q.trim() || g.name.toLowerCase().includes(q.trim().toLowerCase()));
  const scroll = (e) => {
    const el = e.currentTarget;
    if (tab === 'all' && !busy && more.current && el.scrollHeight - el.scrollTop - el.clientHeight < 400) { setBusy(true); setPage((p) => ({ ...p, at: p.at + 30 })); }
  };
  return (
    <div className="flex h-full flex-col gap-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} dir="auto" placeholder={L('ابحث في صور GIF...', 'Search GIFs...')} aria-label={L('ابحث في صور GIF', 'Search GIFs')} className={`${field} h-11 shrink-0`} />
      <div className="flex shrink-0 gap-2">{[['all', L('الكل', 'All')], ['recent', L('الأخيرة', 'Recent')], ['saved', L('محفوظاتي', 'Saved')]].map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-9 rounded-full px-4 text-[13px] font-bold ${tab === id ? 'bg-primary text-primary-foreground' : 'bg-ink/[0.07]'}`}>{label}</button>)}</div>
      <div onScroll={scroll} className="min-h-0 flex-1 overflow-y-auto">
        <div className="columns-2 gap-1.5 sm:columns-3">{shown.map((g) => <Gif key={g.id} g={g} saved={mine.saved.some((s) => s.id === g.id)} busy={sending === g.id} onSend={() => send(g)} onHold={() => setActing(g)} />)}</div>
        {busy && tab === 'all' && <Busy className="py-6" />}
        {!busy && !failed && !shown.length && <p className="py-6 text-center text-[13px] text-muted-foreground">{L('لا يوجد شيء هنا بعد', 'Nothing here yet')}</p>}
        {failed && <p className="py-4 text-center text-[13px] text-muted-foreground">{L('تعذر التحميل، حاول مرة أخرى', 'Could not load, try again')}</p>}
      </div>
      {acting && <ItemBar key={acting.id} name={mine.saved.find((s) => s.id === acting.id)?.name || ''} fav={mine.saved.some((s) => s.id === acting.id)} onClose={() => setActing(null)}
        onFav={() => { toggle(acting); setActing(null); }}
        onName={(name) => { keep({ ...mine, saved: [{ ...acting, name: name || acting.name }, ...mine.saved.filter((s) => s.id !== acting.id)] }); setActing(null); }}
        onDelete={tab === 'recent' ? () => { keep({ ...mine, recent: mine.recent.filter((r) => r.id !== acting.id) }); setActing(null); } : null} />}
      <p className="shrink-0 text-center text-[11px] text-muted-foreground">{L('اضغط مطولا للخيارات', 'Hold for options')} · <bdi>Powered by GIPHY</bdi></p>
    </div>
  );
}

function Gif({ g, saved, busy, onSend, onHold }) {
  const press = useHold(onHold);
  return (
    <button type="button" {...press} onClick={onSend} aria-label={g.name} className={`mb-1.5 block w-full select-none overflow-hidden rounded-xl ${saved ? 'border-2 border-primary' : ''} ${busy ? 'animate-pulse opacity-50' : ''}`}>
      <video src={g.small} autoPlay loop muted playsInline preload="metadata" className="pointer-events-none w-full" />
    </button>
  );
}
