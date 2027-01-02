import { useEffect, useState } from 'react';
import { Clock, Delete, Plus, Smile, Star, Sticker } from 'lucide-react';
import EmojiPicker from './EmojiPicker';
import GifPick from './GifPick';
import { exportLibrary, importLibrary } from '@/lib/chat/library';
import { useLayer } from './useLayer';
import ItemBar from './ItemBar';
import { field, say, useHold, useText } from './ui';

// Stickers live on this device, in the browser's own database.
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('zord-stickers', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('s', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (mode, work) => {
  const base = await db();
  return new Promise((ok, no) => {
    const tx = base.transaction('s', mode); const req = work(tx.objectStore('s'));
    tx.oncomplete = () => { base.close(); ok(req.result); }; tx.onerror = () => { base.close(); no(tx.error); };
  });
};
const PACKS = 'zord-packs';
const readPacks = () => { try { return JSON.parse(localStorage.getItem(PACKS)) || []; } catch { return []; } };
const toSticker = async (file) => {
  const img = await createImageBitmap(file);
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
  const k = 512 / Math.max(img.width, img.height);
  canvas.getContext('2d').drawImage(img, (512 - img.width * k) / 2, (512 - img.height * k) / 2, img.width * k, img.height * k);
  return new Promise((ok) => { canvas.toBlob(ok, 'image/webp', 0.75); });
};

/** Keep a picture as a sticker on this device. */
export const addSticker = async (blob) => { const sticker = await toSticker(blob); await run('readwrite', (s) => s.put({ id: crypto.randomUUID(), blob: sticker, tags: '', used: 0, fav: false, pack: '' })); };

function Stickers({ onSend }) {
  const L = useText();
  const [all, setAll] = useState([]);
  const [tab, setTab] = useState('all');
  const [packs, setPacks] = useState(readPacks);
  const keepPacks = (next) => { setPacks(next); try { localStorage.setItem(PACKS, JSON.stringify(next)); } catch { /* lasts until closed */ } };
  const pack = packs.find((p) => p.id === tab);
  const [q, setQ] = useState('');
  const [failed, setFailed] = useState(false);
  const [acting, setActing] = useState(null);
  const load = () => run('readonly', (s) => s.getAll()).then(setAll, () => setFailed(true));
  useEffect(() => { load(); }, []);
  const save = (row) => run('readwrite', (s) => s.put(row)).then(load, () => setFailed(true));
  const add = async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    for (const f of files) {
      try { await save({ id: crypto.randomUUID(), blob: await toSticker(f), tags: q.trim(), used: 0, fav: false, pack: pack?.id || '' }); } catch { setFailed(true); }
    }
    setQ('');
  };
  const send = (row) => {
    save({ ...row, used: Date.now() });
    onSend(new File([row.blob], `zsticker-${row.id}.webp`, { type: 'image/webp' }));
  };
  const rows = all.filter((r) => (tab === 'fav' ? r.fav : tab === 'recent' ? r.used : pack ? r.pack === pack.id : true) && (!q.trim() || r.tags.includes(q.trim()))).sort((a, b) => b.used - a.used);
  return (
    <div className="flex h-full flex-col gap-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} dir="auto" placeholder={L('ابحث عن ملصق أو إيموجي...', 'Search stickers...')} aria-label={L('بحث الملصقات', 'Search stickers')} className={`${field} h-11 shrink-0`} />
      {pack && <div className="flex shrink-0 items-center gap-2"><input value={pack.name} maxLength={30} onChange={(e) => keepPacks(packs.map((p) => (p.id === pack.id ? { ...p, name: e.target.value } : p)))} aria-label={L('اسم المجموعة', 'Pack name')} className={`${field} h-10 min-w-0 flex-1`} />
        <button type="button" onClick={() => { keepPacks(packs.filter((p) => p.id !== pack.id)); setTab('all'); }} className="min-h-10 shrink-0 rounded-full bg-ink/[0.07] px-4 text-[13px] font-bold text-danger">{L('حذف المجموعة', 'Delete pack')}</button></div>}
      <div className="grid min-h-0 flex-1 grid-cols-5 content-start gap-2 overflow-y-auto">
        <label className="grid aspect-square cursor-pointer place-items-center rounded-2xl border border-dashed border-primary/60 text-primary" aria-label={L('إنشاء ملصق', 'Create sticker')}><span className="flex flex-col items-center gap-0.5 text-center text-[9.5px] font-bold leading-tight"><Plus size={22} />{L('إنشاء ملصق', 'Create')}</span><input type="file" accept="image/*" multiple hidden onChange={add} /></label>
        {rows.map((r) => <Tile key={r.id} row={r} onSend={() => send(r)} onHold={() => setActing(r)} />)}
      </div>
      {acting && <ItemBar key={acting.id} name={acting.tags} fav={acting.fav} onClose={() => setActing(null)}
        onFav={() => { save({ ...acting, fav: !acting.fav }); setActing(null); }}
        onName={(tags) => { save({ ...acting, tags }); setActing(null); }}
        packs={packs} pack={acting.pack || ''} onMove={(id) => { save({ ...acting, pack: id }); setActing(null); }}
        onDelete={() => { if (tab === 'recent') save({ ...acting, used: 0 }); else run('readwrite', (s) => s.delete(acting.id)).then(load, () => setFailed(true)); setActing(null); }} />}
      <p className="shrink-0 text-center text-[11px] text-muted-foreground">{failed ? L('تعذر حفظ الملصقات على هذا الجهاز', 'Stickers could not be saved on this device') : L('+ لإنشاء ملصق (اكتب وسمه في البحث أولا). اضغط مطولا للخيارات', '+ makes a sticker. Hold one for options')}</p>
      <div className="flex shrink-0 gap-2 overflow-x-auto [scrollbar-width:none]">{[['recent', Clock, L('الأخيرة', 'Recent')], ['fav', Star, L('المفضلة', 'Favourites')], ['all', Sticker, L('الكل', 'All')]].map(([id, Icon, label]) => <button key={id} type="button" aria-pressed={tab === id} aria-label={label} onClick={() => setTab(id)} className={`grid h-11 w-12 shrink-0 place-items-center rounded-2xl ${tab === id ? 'bg-primary text-primary-foreground' : 'bg-ink/[0.07]'}`}><Icon size={18} /></button>)}
        {packs.map((p) => <button key={p.id} type="button" aria-pressed={tab === p.id} onClick={() => setTab(p.id)} className={`h-11 max-w-28 shrink-0 truncate rounded-2xl px-3 text-[12.5px] font-bold ${tab === p.id ? 'bg-primary text-primary-foreground' : 'bg-ink/[0.07]'}`}>{p.name || '…'}</button>)}
        <button type="button" aria-label={L('مجموعة جديدة', 'New pack')} onClick={() => { const id = crypto.randomUUID(); keepPacks([...packs, { id, name: `${L('مجموعة', 'Pack')} ${packs.length + 1}` }]); setTab(id); }} className="grid h-11 w-12 shrink-0 place-items-center rounded-2xl border border-dashed border-primary/60 text-primary"><Plus size={18} /></button>
      </div>
    </div>
  );
}
function Tile({ row, onSend, onHold }) {
  const press = useHold(onHold);
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(row.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [row.blob]);
  return <button type="button" {...press} onClick={onSend} aria-label={row.tags || 'sticker'} className="relative aspect-square select-none active:scale-95">{url && <img src={url} alt="" draggable="false" className="h-full w-full object-contain" />}{row.fav && <Star size={12} className="absolute end-0 top-0 fill-primary text-primary" />}</button>;
}

/** Emoji, GIFs and stickers in one drawer under the message box. */
export default function MediaPanel({ onEmoji, onBackspace, onSend, onClose }) {
  const L = useText();
  const [tab, setTab] = useState('emoji');
  const [loaded, setLoaded] = useState(0);
  useLayer(true, onClose);
  // Ask the browser not to clear the saved stickers and GIFs when space runs low.
  useEffect(() => { navigator.storage?.persist?.().catch(() => {}); }, []);
  const restore = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { await importLibrary(file); setLoaded((n) => n + 1); say(L('تمت الاستعادة', 'Restored')); } catch { say(L('الملف غير صالح أو لا توجد مساحة', 'Bad file, or no space left')); }
  };
  return (
    <div className="chat-drawer mt-2 rounded-t-3xl border border-ink/10 bg-ink/[0.04] p-2">
      <button type="button" onClick={onClose} aria-label={L('إغلاق اللوحة', 'Close drawer')} className="mx-auto flex h-6 w-24 items-start justify-center"><span className="h-1.5 w-12 rounded-full bg-ink/30" /></button>
      <div role="tablist" className="mx-auto mb-2 flex w-64 overflow-hidden rounded-full border border-ink/15">
        {[['emoji', <Smile key="i" size={20} />, L('الإيموجي', 'Emoji')], ['gif', 'GIF', 'GIF'], ['stickers', <Sticker key="s" size={20} />, L('الملصقات', 'Stickers')]].map(([id, face, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-label={label} onClick={() => setTab(id)} className={`grid h-10 flex-1 place-items-center text-[13px] font-black ${tab === id ? 'bg-primary/25 text-primary' : ''}`}>{face}</button>)}
      </div>
      {tab === 'emoji' && <div className="mb-1 flex justify-end"><button type="button" onClick={onBackspace} aria-label={L('حذف', 'Backspace')} className="grid h-10 w-14 place-items-center rounded-full bg-ink/[0.07]"><Delete size={19} /></button></div>}
      {tab === 'emoji' ? <EmojiPicker onPick={onEmoji} /> : <div key={`${tab}-${loaded}`} className="chat-drawer-body h-[55dvh]">{tab === 'gif' ? <GifPick onPick={onSend} /> : <Stickers onSend={onSend} />}</div>}
      {tab !== 'emoji' && <div className="mt-2 flex gap-2 text-[12px] font-bold">
        <button type="button" onClick={() => exportLibrary().then(() => say(L('حُفظت النسخة في التنزيلات', 'Backup saved to Downloads')), () => say(L('تعذر النسخ', 'Backup failed')))} className="min-h-9 flex-1 rounded-full bg-ink/[0.07]">{L('نسخة احتياطية', 'Back up')}</button>
        <label className="grid min-h-9 flex-1 cursor-pointer place-items-center rounded-full bg-ink/[0.07]">{L('استعادة', 'Restore')}<input type="file" accept="application/json,.json" hidden onChange={restore} /></label>
      </div>}
    </div>
  );
}
