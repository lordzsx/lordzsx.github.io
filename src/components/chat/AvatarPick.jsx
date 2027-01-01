import { useEffect, useState } from 'react';
import { ImageUp, Search } from 'lucide-react';
import { Busy, Sheet, field, solid, useText } from './ui';

const QUERY = 'query($q:String){Page(perPage:30){characters(search:$q,sort:FAVOURITES_DESC){id name{full} image{large}}}}';

/** A profile picture: an anime or manga character found by name, or one from the device. */
export default function AvatarPick({ open, onClose, onUrl, onFile }) {
  const L = useText();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const stop = new AbortController();
    setRows(null); setFailed(false);
    const t = setTimeout(() => {
      fetch('https://graphql.anilist.co', { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: QUERY, variables: q.trim() ? { q: q.trim() } : {} }) })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('busy'))))
        .then((j) => setRows(j.data.Page.characters.filter((c) => c.image?.large && !c.image.large.includes('default.jpg'))))
        .catch((e) => { if (e.name !== 'AbortError') setFailed(true); });
    }, 350);
    return () => { clearTimeout(t); stop.abort(); };
  }, [open, q]);
  return (
    <Sheet open={open} onClose={onClose} title={L('صورة الحساب', 'Profile picture')} tall>
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-5">
        <label className={`${solid} w-full shrink-0 cursor-pointer`}><ImageUp size={17} />{L('من الجهاز', 'From this device')}
          <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { onClose(); onFile(f); } }} /></label>
        <div className="relative shrink-0">
          <Search size={17} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-ink/50" />
          <input value={q} onChange={(e) => setQ(e.target.value)} dir="auto" placeholder={L('ابحث عن شخصية (بالإنجليزية)', 'Search for a character')} aria-label={L('ابحث عن شخصية', 'Search for a character')} className={`${field} h-12 ps-11`} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {failed ? <p className="py-6 text-center text-[13.5px] text-muted-foreground">{L('تعذر البحث، حاول بعد قليل', 'Search failed, try again shortly')}</p> : !rows ? <Busy className="py-8" /> : !rows.length ? <p className="py-6 text-center text-[13.5px] text-muted-foreground">{L('لا نتائج', 'Nothing found')}</p>
            : <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">{rows.map((c) => <button key={c.id} type="button" onClick={() => { onClose(); onUrl(c.image.large); }} className="flex min-w-0 flex-col items-center gap-1.5 active:scale-95"><img src={c.image.large} alt="" loading="lazy" className="aspect-square w-full rounded-full object-cover object-top" /><span dir="auto" className="w-full truncate text-center text-[12px] font-bold">{c.name.full}</span></button>)}</div>}
        </div>
      </div>
    </Sheet>
  );
}
