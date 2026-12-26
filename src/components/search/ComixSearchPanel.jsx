import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, Loader2, Plus } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { searchComix } from '@/lib/comix';
import { addItem, addNotification } from '@/lib/storage';

const TYPE_LABEL = { MANHWA: 'مانهوا', MANHUA: 'مانها', MANGA: 'مانجا' };

/**
 * Comix results for the current search term. One request per term feeds both
 * the chapter numbers (so a work is never added blind) and the "add to library"
 * shortcut for works the catalogue does not carry.
 */
export default function ComixSearchPanel({ query = '', enabled = true }) {
  const { t, lang } = useLang();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState(() => new Set());

  useEffect(() => {
    const q = query.trim();
    if (!enabled || q.length < 3) { setRows([]); return undefined; }
    let on = true;
    setLoading(true);
    searchComix(q)
      .then((list) => { if (on) setRows(list); })
      .catch(() => { if (on) setRows([]); })
      .finally(() => { if (on) setLoading(false); });
    return () => { on = false; };
  }, [query, enabled]);

  if (!enabled || query.trim().length < 3) return null;
  if (!loading && !rows.length) return null;

  const addToLibrary = (row) => {
    addItem('manga', {
      title: row.title,
      type: TYPE_LABEL[row.type] || 'مانجا',
      status: 'قراءة لاحقاً',
      chapters: Number(row.chapter) || null,
      imageUrl: row.cover || null,
      genre: '',
      notes: '',
      malId: '',
      comixUrl: row.href,
    });
    setAdded((prev) => new Set(prev).add(row.href));
    addNotification({ message: t('searchPage.comix.added', { title: row.title }) });
  };

  return (
    <div className="mb-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-black text-amber-200">
          <BookOpen size={12} /> {t('searchPage.comix.title')}
        </p>
        {loading && <Loader2 size={12} className="animate-spin text-white/35" />}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {rows.map((row) => (
          <div key={row.href} className="w-[142px] shrink-0 rounded-xl border border-white/[0.07] bg-[#121212] p-2">
            {row.cover ? (
              <img src={row.cover} alt="" loading="lazy" decoding="async" className="mb-1.5 h-[92px] w-full rounded-lg object-cover" />
            ) : (
              <div className="mb-1.5 h-[92px] w-full rounded-lg bg-white/[0.04]" />
            )}
            <p className="truncate text-[11px] font-black text-white/85" dir="auto">{row.title}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[9.5px] font-bold text-white/40">
              {row.chapter ? (
                <span className="text-primary">{t('searchPage.comix.chapters', { n: row.chapter })}</span>
              ) : <span>—</span>}
              {row.type && <span className="rounded bg-white/10 px-1">{TYPE_LABEL[row.type] || 'مانجا'}</span>}
            </p>
            <div className="mt-1.5 flex gap-1">
              <a
                href={row.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-7 flex-1 items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] text-[9.5px] font-bold text-white/70"
              >
                {t('searchPage.comix.open')} <ExternalLink size={9} />
              </a>
              <button
                type="button"
                onClick={() => addToLibrary(row)}
                disabled={added.has(row.href)}
                aria-label={t('searchPage.comix.add')}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary disabled:opacity-40"
              >
                <Plus size={11} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
