/**
 * /novel/:workId           a novel the user added from a file (`bk:` works)
 * /novel/:workId/:bookId   the reader, for any novel
 * Novels from the catalogue keep their normal work page; only the reader is here.
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, BookOpenText, Heart } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { useBooks } from '@/lib/novels/store';
import { addItem, deleteItem, getBlockedSection, getSection, isFavorite, toggleFavorite, updateItem, useLibraryVersion } from '@/lib/storage';
import { getContinueFor } from '@/lib/continueStore';
import { detailPathFor, parseWorkId } from '@/lib/workId';
import { toast } from '@/components/ui/use-toast';
import LibraryButton from '@/components/LibraryButton';
import NovelShelf, { readerPath } from '@/components/novel/NovelShelf';
import Volume from '@/components/media/Volume';

const NovelReader = lazy(() => import('@/components/novel/NovelReader'));
const READING = 'يقرأ حالياً';
const PLANNED = 'قراءة لاحقاً';
const DONE = 'مكتمل';

export default function NovelPage() {
  const { workId, bookId } = useParams();
  const { t, dir } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const version = useLibraryVersion();
  const books = useBooks(workId);
  const [, refresh] = useState(0);
  const local = parseWorkId(workId).source === 'bk';
  const row = useMemo(() => { void version; return getSection('manga').find((item) => String(item.malId) === workId) || null; }, [workId, version]);
  // Hidden in normal mode: the row exists but this account may not see it now.
  const hidden = useMemo(() => { void version; return !row && (getBlockedSection('manga') || []).some((item) => String(item.malId) === workId); }, [row, workId, version]);
  const book = (books || []).find((item) => item.id === bookId) || null;
  const saved = getContinueFor('manga', workId);
  const given = location.state?.details || {};
  const title = row?.title || given.title || saved?.title || books?.[0]?.title || '';
  const image = row?.imageUrl || given.imageUrl || saved?.imageUrl || '';
  const home = local ? `/novel/${encodeURIComponent(workId)}` : detailPathFor('manga', workId);

  // Opening the file is the moment a planned novel becomes a current one.
  useEffect(() => {
    if (book && row?.status === PLANNED) updateItem('manga', row.id, { status: READING });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id, row?.id]);

  if (!local && !bookId) return <Navigate to={home} replace state={{ autoTab: 'chapters' }} />;
  if (hidden) {
    return <div className="flex min-h-[60vh] items-center justify-center px-8 text-center text-sm font-bold text-muted-foreground" dir={dir}>{t('novel.error.adult')}</div>;
  }

  const setStatus = (status) => {
    if (row?.status === status) { deleteItem('manga', row.id); return; }
    if (row) updateItem('manga', row.id, { status });
    else addItem('manga', { malId: workId, title, imageUrl: image, status, type: 'Novel', genre: '', chapters: null, notes: '' });
  };
  const close = () => (location.state?.inApp ? navigate(-1) : navigate(home, { replace: true, state: { autoTab: 'chapters' } }));
  const next = book ? books[books.indexOf(book) + 1] || null : null;
  const fav = isFavorite(`mal_${workId}`, 'manga');

  return (
    <div className="page-x mx-auto w-full max-w-3xl py-4 pb-28 lg:pb-10" dir={dir}>
      <button type="button" onClick={() => navigate(-1)} aria-label={t('novel.back')} className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-white/[0.06] active:scale-95">
        <ArrowRight size={20} className={dir === 'ltr' ? 'rotate-180' : ''} />
      </button>
      <div className="mb-6 flex items-end gap-4">
        <div className="w-[120px] flex-shrink-0 sm:w-[150px]"><Volume image={books?.find((item) => item.cover)?.cover || image} title={title} /></div>
        <div className="min-w-0 flex-1">
          <p className="mb-1 flex items-center gap-1.5 text-[12px] font-bold text-primary"><BookOpenText size={14} /> {t('novel.type')}</p>
          <h1 className="text-xl font-black leading-snug text-foreground [overflow-wrap:anywhere] sm:text-2xl"><bdi>{title}</bdi></h1>
          {books?.[0]?.author && <p className="mt-1 text-[13px] text-muted-foreground"><bdi>{books[0].author}</bdi></p>}
          <div className="mt-3 flex gap-2">
            <div className="min-w-0 flex-1"><LibraryButton section="manga" selectedStatus={row?.status} onSelect={setStatus} onRemove={() => { if (row) deleteItem('manga', row.id); }} /></div>
            <button type="button" aria-pressed={fav} aria-label={t('animeDetail.aria.favorite')}
              onClick={() => { toggleFavorite({ id: `mal_${workId}`, title, imageUrl: image, score: null }, 'manga'); refresh((n) => n + 1); }}
              className={`grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl border ${fav ? 'border-red-500/30 bg-red-500/10 text-red-400' : 'border-white/10 bg-white/[0.05] text-white/60'}`}>
              <Heart size={17} className={fav ? 'fill-red-400' : ''} />
            </button>
          </div>
        </div>
      </div>
      {bookId && books && !book && <p className="mb-3 rounded-2xl bg-amber-400/10 px-4 py-3 text-[13px] font-bold leading-relaxed text-amber-300">{t('novel.error.missing')}</p>}
      <NovelShelf workId={workId} details={{ title, imageUrl: image }} />
      {book && (
        <Suspense fallback={<div className="fixed inset-0 z-[180] bg-black" />}>
          <NovelReader key={book.id} workId={workId} meta={book} title={books.length > 1 || !title ? book.title : title} imageUrl={image} genre={row?.genre || ''}
            nextBook={next} onClose={close}
            onNextBook={(item) => navigate(readerPath(workId, item.id), { replace: true, state: location.state })}
            onFinish={row && row.status !== DONE ? () => { updateItem('manga', row.id, { status: DONE }); toast({ title: t('animeDetail.toast.statusChanged') }); close(); } : null} />
        </Suspense>
      )}
    </div>
  );
}
