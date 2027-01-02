import { useEffect, useRef, useState } from 'react';
import ItemBar from './ItemBar';
import { Busy, field, useHold, useText } from './ui';

// A web key is meant to ship inside the page.
const KEY = 'Ogy87Y32NgOO5FbPx2ffTmcaCcDAmB4W';
const STORE = 'zord-gifs';
const PACKS = 'zord-gif-packs';
const readPacks = () => { try { return JSON.parse(localStorage.getItem(PACKS)) || []; } catch { return []; } };
// GIFs added from the device are files, so they go in the browser's database.
const files = (mode, work) => new Promise((ok, no) => {
  const open = indexedDB.open('zord-gifs', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('g');
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('g', mode); const req = work(tx.objectStore('g'));
    tx.oncomplete = () => { open.result.close(); ok(req.result); }; tx.onerror = () => { open.result.close(); no(tx.error); };
  };
});
const read = () => { try { return JSON.parse(localStorage.getItem(STORE)) || { recent: [], saved: [] }; } catch { return { recent: [], saved: [] }; } };

/** Keep a GIF from a chat in "Saved"; the file itself is stored, so it outlives the message. */
export const addGif = async (blob, id) => {
  await files('readwrite', (s) => s.put(blob, id));
  const list = read();
  localStorage.setItem(STORE, JSON.stringify({ ...list, saved: [{ id, local: true, name: 'GIF', pack: '' }, ...list.saved.filter((s) => s.id !== id)] }));
};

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
  const [link, setLink] = useState('');
  const [packs, setPacks] = useState(readPacks);
  const keepPacks = (next) => { setPacks(next); try { localStorage.setItem(PACKS, JSON.stringify(next)); } catch { /* lasts until closed */ } };
  const pack = packs.find((p) => p.id === tab);
  const add = async (e) => {
    const picked = [...e.target.files]; e.target.value = '';
    const added = [];
    for (const f of picked) {
      if (f.type !== 'image/gif') continue;
      const id = crypto.randomUUID();
      try { await files('readwrite', (s) => s.put(f, id)); added.push({ id, local: true, name: f.name.replace(/\.gif$/i, ''), pack: pack?.id || '' }); } catch { setFailed(true); }
    }
    if (!added.length) return;
    keep({ ...mine, saved: [...added, ...mine.saved] });
    if (!pack) setTab('saved');
  };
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
        const got = j.data.map((g) => ({ id: g.id, name: g.title || 'GIF', small: g.images.fixed_width_small.mp4, full: g.images.fixed_width.url || g.images.downsized.url }));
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
      let blob;
      if (g.local) blob = await files('readonly', (s) => s.get(g.id));
      else { const res = await fetch(g.full); if (!res.ok) throw new Error('gone'); blob = await res.blob(); }
      if (!blob) throw new Error('gone');
      keep({ ...mine, recent: [g, ...mine.recent.filter((r) => r.id !== g.id)].slice(0, 30) });
      const type = blob.type || 'image/gif';
      onPick(new File([blob], `${g.id}.${type.split('/')[1]}`, { type }));
    } catch { setFailed(true); } finally { lock.current = false; setSending(''); }
  };
  const addLink = async () => {
    try {
      const url = new URL(link.trim());
      if (url.protocol !== 'https:') throw new Error('not_https');
      const blob = await (await fetch(url)).blob();
      if (blob.type !== 'image/gif' || blob.size > 8 * 1024 * 1024) throw new Error('not_gif');
      await add({ target: { files: [new File([blob], 'link.gif', { type: 'image/gif' })], value: '' } });
      setLink('');
    } catch { setFailed(true); }
  };
  const shown = tab === 'all' ? rows : (pack ? mine.saved.filter((s) => s.pack === pack.id) : mine[tab] || []).filter((g) => !q.trim() || g.name.toLowerCase().includes(q.trim().toLowerCase()));
  const scroll = (e) => {
    const el = e.currentTarget;
    if (tab === 'all' && !busy && more.current && el.scrollHeight - el.scrollTop - el.clientHeight < 400) { setBusy(true); setPage((p) => ({ ...p, at: p.at + 30 })); }
  };
  return (
    <div className="flex h-full flex-col gap-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} dir="auto" placeholder={L('ابحث في صور GIF...', 'Search GIFs...')} aria-label={L('ابحث في صور GIF', 'Search GIFs')} className={`${field} h-11 shrink-0`} />
      <div className="flex shrink-0 gap-2 overflow-x-auto [scrollbar-width:none] [&>button]:shrink-0">{[['all', L('الكل', 'All')], ['recent', L('الأخيرة', 'Recent')], ['saved', L('محفوظاتي', 'Saved')]].map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-9 rounded-full px-4 text-[13px] font-bold ${tab === id ? 'bg-primary text-primary-foreground' : 'bg-ink/[0.07]'}`}>{label}</button>)}
        {packs.map((p) => <button key={p.id} type="button" aria-pressed={tab === p.id} onClick={() => setTab(p.id)} className={`min-h-9 max-w-28 truncate rounded-full px-4 text-[13px] font-bold ${tab === p.id ? 'bg-primary text-primary-foreground' : 'bg-ink/[0.07]'}`}>{p.name || '…'}</button>)}
        <button type="button" onClick={() => { const id = crypto.randomUUID(); keepPacks([...packs, { id, name: `${L('مجموعة', 'Pack')} ${packs.length + 1}` }]); setTab(id); }} className="min-h-9 rounded-full border border-dashed border-primary/60 px-3 text-[13px] font-bold text-primary">+ {L('مجموعة', 'Pack')}</button>
      </div>
      {pack && <div className="flex shrink-0 items-center gap-2"><input value={pack.name} maxLength={30} onChange={(e) => keepPacks(packs.map((p) => (p.id === pack.id ? { ...p, name: e.target.value } : p)))} aria-label={L('اسم المجموعة', 'Pack name')} className={`${field} h-10 min-w-0 flex-1`} />
        <button type="button" onClick={() => { keepPacks(packs.filter((p) => p.id !== pack.id)); setTab('saved'); }} className="min-h-10 shrink-0 rounded-full bg-ink/[0.07] px-4 text-[13px] font-bold text-danger">{L('حذف المجموعة', 'Delete pack')}</button></div>}
      <label className="flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/60 text-[13px] font-bold text-primary">+ {L('إضافة GIF من جهازك', 'Add a GIF from your device')}<input type="file" accept="image/gif" multiple hidden onChange={add} /></label>
      {tab !== 'all' && tab !== 'recent' && <div className="flex shrink-0 gap-2"><input value={link} onChange={(e) => setLink(e.target.value)} dir="ltr" inputMode="url" placeholder="https://….gif" aria-label={L('رابط GIF', 'GIF link')} className={`${field} h-10 min-w-0 flex-1`} />
        <button type="button" onClick={addLink} disabled={!link.trim()} className="min-h-10 shrink-0 rounded-full bg-primary px-4 text-[13px] font-bold text-primary-foreground disabled:opacity-40">{L('إضافة', 'Add')}</button></div>}
      <div onScroll={scroll} className="min-h-0 flex-1 overflow-y-auto">
        <div className="columns-3 gap-1.5">{shown.map((g) => <Gif key={g.id} g={g} saved={mine.saved.some((s) => s.id === g.id)} busy={sending === g.id} onSend={() => send(g)} onHold={() => setActing(g)} />)}</div>
        {busy && tab === 'all' && <Busy className="py-6" />}
        {!busy && !failed && !shown.length && <p className="py-6 text-center text-[13px] text-muted-foreground">{L('لا يوجد شيء هنا بعد', 'Nothing here yet')}</p>}
        {failed && <p className="py-4 text-center text-[13px] text-muted-foreground">{L('تعذر التحميل، حاول مرة أخرى', 'Could not load, try again')}</p>}
      </div>
      {acting && <ItemBar key={acting.id} name={mine.saved.find((s) => s.id === acting.id)?.name || ''} fav={mine.saved.some((s) => s.id === acting.id)} onClose={() => setActing(null)}
        onFav={() => { if (!acting.local) toggle(acting); setActing(null); }}
        onName={(name) => { keep({ ...mine, saved: [{ ...acting, name: name || acting.name }, ...mine.saved.filter((s) => s.id !== acting.id)] }); setActing(null); }}
        packs={packs} pack={mine.saved.find((s) => s.id === acting.id)?.pack || ''}
        onMove={(id) => { const had = mine.saved.find((s) => s.id === acting.id) || acting; keep({ ...mine, saved: [{ ...had, pack: id }, ...mine.saved.filter((s) => s.id !== acting.id)] }); setActing(null); }}
        onDelete={tab === 'recent' ? () => { keep({ ...mine, recent: mine.recent.filter((r) => r.id !== acting.id) }); setActing(null); } : acting.local ? () => { keep({ recent: mine.recent.filter((r) => r.id !== acting.id), saved: mine.saved.filter((s) => s.id !== acting.id) }); files('readwrite', (s) => s.delete(acting.id)).catch(() => setFailed(true)); setActing(null); } : null} />}
      <p className="shrink-0 text-center text-[11px] text-muted-foreground">{L('اضغط مطولا للخيارات', 'Hold for options')} · <bdi>Powered by GIPHY</bdi></p>
    </div>
  );
}

function Gif({ g, saved, busy, onSend, onHold }) {
  const press = useHold(onHold);
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!g.local) return undefined;
    let made = '';
    files('readonly', (s) => s.get(g.id)).then((blob) => { if (blob) { made = URL.createObjectURL(blob); setUrl(made); } }, () => {});
    return () => { if (made) URL.revokeObjectURL(made); };
  }, [g.id, g.local]);
  return (
    <button type="button" {...press} onClick={onSend} aria-label={g.name} className={`relative mb-1.5 block w-full select-none overflow-hidden rounded-xl ${saved ? 'border-2 border-primary' : ''} ${busy ? 'animate-pulse opacity-50' : ''}`}>
      {g.local ? <img src={url || undefined} alt="" className="pointer-events-none min-h-16 w-full" />
        : <video src={g.small} autoPlay loop muted playsInline preload="metadata" className="pointer-events-none w-full" />}
      <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1 text-[9px] font-black text-white">GIF</span>
    </button>
  );
}
