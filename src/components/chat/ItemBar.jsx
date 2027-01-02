import { useState } from 'react';
import { Check, Star, Trash2, X } from 'lucide-react';
import { field, useText } from './ui';
import { useLayer } from './useLayer';

/** What can be done with one sticker or GIF: name it, keep it, remove it. */
export default function ItemBar({ name, fav, onName, onFav, onDelete, onClose, packs, pack, onMove }) {
  const L = useText();
  const [text, setText] = useState(name || '');
  useLayer(true, onClose);
  const tool = 'grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink/[0.07]';
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      {packs?.length > 0 && <select value={pack} onChange={(e) => onMove(e.target.value)} aria-label={L('المجموعة', 'Pack')} className={`${field} h-11 w-full`}><option value="">{L('بدون مجموعة', 'No pack')}</option>{packs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      <input value={text} onChange={(e) => setText(e.target.value)} dir="auto" maxLength={60} placeholder={L('اسم للبحث', 'A name to search by')} aria-label={L('الاسم', 'Name')} className={`${field} h-11 min-w-0 flex-1`} />
      <button type="button" onClick={() => onName(text.trim())} aria-label={L('حفظ الاسم', 'Save name')} className={tool}><Check size={18} /></button>
      <button type="button" onClick={onFav} aria-pressed={fav} aria-label={L('المفضلة', 'Favourite')} className={tool}><Star size={18} className={fav ? 'fill-primary text-primary' : ''} /></button>
      {onDelete && <button type="button" onClick={onDelete} aria-label={L('حذف', 'Delete')} className={`${tool} text-danger`}><Trash2 size={18} /></button>}
      <button type="button" onClick={onClose} aria-label={L('إغلاق', 'Close')} className={tool}><X size={18} /></button>
    </div>
  );
}
