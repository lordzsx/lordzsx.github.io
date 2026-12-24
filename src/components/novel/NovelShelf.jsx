import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpenText, FilePlus2, Loader2, Trash2 } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { toast } from '@/components/ui/use-toast';
import { deleteBook, getPlace, importBook, useBooks } from '@/lib/novels/store';

export const BOOK_TYPES = '.epub,.txt,application/epub+zip,text/plain';
export const readerPath = (workId, bookId) => `/novel/${encodeURIComponent(workId)}/${bookId}`;

const sizeText = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Pick files and add them. `onAdded` gets the books that worked. */
export function useBookImport({ workId = null, onAdded } = {}) {
  const { t } = useLang();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const onFiles = async (event) => {
    const files = [...(event.target.files || [])];
    event.target.value = '';
    if (!files.length) return;
    setBusy(true);
    const added = [];
    for (const file of files) {
      try { added.push(await importBook(file, { workId })); } catch (err) {
        toast({ title: t(`novel.error.${err?.code || 'broken'}`), description: file.name, variant: 'destructive' });
      }
    }
    setBusy(false);
    if (added.length) {
      toast({ title: added.length > 1 ? t('novel.addedMany', { n: added.length }) : t('novel.added', { title: added[0].title }) });
      onAdded?.(added);
    }
  };
  const field = <input ref={input} type="file" multiple accept={BOOK_TYPES} onChange={onFiles} className="hidden" data-novel-input />;
  return { field, busy, pick: () => input.current?.click() };
}

/** The volumes of one novel on this device, or every file when `workId` is null. */
export default function NovelShelf({ workId = null, details = {} }) {
  const { t, dir } = useLang();
  const navigate = useNavigate();
  const books = useBooks(workId);
  const [asking, setAsking] = useState(null);
  const { field, busy, pick } = useBookImport({ workId });
  const rows = useMemo(() => (books || []).map((book) => ({ book, place: getPlace(book.workId, book.id) })), [books]);
  const latest = rows.reduce((best, row) => (row.place && (!best || row.place.at > best.place.at) ? row : best), null);
  const open = (book) => navigate(readerPath(book.workId, book.id), { state: { inApp: true, details } });
  if (!books) return null;

  return (
    <div className="mb-8" dir={dir}>
      {field}
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-white/15 px-6 py-12 text-center">
          <BookOpenText size={34} className="text-primary" />
          <p className="text-base font-black text-foreground">{t('novel.shelf.empty')}</p>
          <p className="max-w-sm text-[13px] leading-relaxed text-muted-foreground">{t('novel.shelf.hint')}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map(({ book, place }) => (
            <li key={book.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-card p-2.5">
              <button type="button" onClick={() => open(book)} className="flex min-w-0 flex-1 items-center gap-3 text-start active:scale-[0.99]">
                <span className="grid h-[72px] w-12 flex-shrink-0 place-items-center overflow-hidden rounded-lg bg-white/[0.06]">
                  {book.cover ? <img src={book.cover} alt="" className="h-full w-full object-cover" /> : <BookOpenText size={20} className="text-primary" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[14px] font-black text-foreground"><bdi>{book.title}</bdi></span>
                  <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">{[book.author, book.format.toUpperCase(), sizeText(book.size)].filter(Boolean).map((part, i) => <span key={part}>{i ? ' · ' : ''}<bdi>{part}</bdi></span>)}</span>
                  <span className="mt-2 flex items-center gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${place?.pct || 0}%` }} /></span>
                    <span className="text-[12px] font-bold tabular-nums text-muted-foreground">{Math.round(place?.pct || 0)}%</span>
                  </span>
                </span>
              </button>
              {asking === book.id ? (
                <button type="button" autoFocus onBlur={() => setAsking(null)} onClick={() => { setAsking(null); deleteBook(book.id).then(() => toast({ title: t('novel.deleted') })).catch(() => {}); }}
                  className="min-h-11 flex-shrink-0 rounded-xl bg-red-600 px-3 text-[12px] font-black text-white">{t('novel.deleteConfirm')}</button>
              ) : (
                <button type="button" onClick={() => setAsking(book.id)} aria-label={t('novel.delete')} className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-white/10"><Trash2 size={17} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {latest && (
          <button type="button" onClick={() => open(latest.book)} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-sm font-black text-primary-foreground active:scale-[0.98]">
            <BookOpenText size={17} /> {t('novel.continue')}
          </button>
        )}
        <button type="button" onClick={pick} disabled={busy}
          className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-black active:scale-[0.98] ${latest ? 'border border-white/15 bg-white/[0.05] text-foreground' : 'bg-primary text-primary-foreground'}`}>
          {busy ? <Loader2 size={17} className="animate-spin" /> : <FilePlus2 size={17} />} {t(rows.length && workId ? 'novel.addVolume' : 'novel.addFile')}
        </button>
      </div>
      <p className="mt-2.5 text-[12px] leading-relaxed text-muted-foreground">{t('novel.shelf.device')}</p>
    </div>
  );
}
