import { useEffect, useRef } from 'react';
import { Search } from 'lucide-react';
import { CardSpace, VolumeSkeleton } from '@/components/media/Volume';
import { ListError } from '@/components/media/ListStates';
import AutoRetry from '@/components/AutoRetry';
import { useLang } from '@/lib/i18n';
import { useFirstScreen } from '@/hooks/useFirstScreen';
import { ZSpinner } from '@/components/LogoLoader';

/**
 * The result list of a filtered catalogue (see hooks/useCatalog.js) with every
 * state it can be in: loading, nothing yet, nothing at all, failed, the end.
 */
export default function CatalogList({ list, items = list.items, renderItem, gridClass, heading = '', id, emptyTitle, emptyHint, onReset = null, Icon = Search, skeleton = null, endText = '' }) {
  const { t } = useLang();
  const { loading, failed, done, note, more, retry } = list;
  const loader = useRef(null);
  const shows = useFirstScreen();
  const canLoad = !loading && !failed && !done && items.length > 0;

  useEffect(() => {
    const el = loader.current;
    if (!el || !canLoad) return undefined;
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) more(); }, { rootMargin: '700px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [canLoad, more, items.length]);

  if (!items.length) {
    if (failed) {
      return (
        <div className="flex flex-col items-center gap-3 px-2 py-16 text-center">
          <ListError message={t('discover.loadFailed')} onRetry={retry} retryId={id} />
        </div>
      );
    }
    if (loading) return <div className={gridClass}>{skeleton || Array.from({ length: 18 }, (_, i) => <VolumeSkeleton key={i} />)}</div>;
    const looking = !done;
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center" role="status">
        <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-muted/30"><Icon size={22} className="text-muted-foreground" /></div>
        <p className="text-sm font-bold text-foreground">{looking ? t('filter.keepLooking') : emptyTitle || t('discover.noResults')}</p>
        {!looking && <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">{note === 'conflict' ? t('filter.note.conflict') : emptyHint || t('discover.tryAnother')}</p>}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {looking && <button type="button" onClick={more} className="h-11 rounded-xl bg-primary px-5 text-[12.5px] font-black text-primary-foreground active:scale-[.97]">{t('filter.keepLookingBtn')}</button>}
          {onReset && <button type="button" onClick={onReset} className="h-11 rounded-xl border border-primary/30 px-5 text-[12.5px] font-bold text-primary active:scale-[.97]">{t('filter.clearAll')}</button>}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-xs font-bold text-muted-foreground">{heading}</p>
        <p className="flex-shrink-0 text-[11.5px] tabular-nums text-muted-foreground" role="status">
          {t(done ? 'filter.countAll' : 'filter.countSoFar', { n: items.length })}
        </p>
      </div>
      {note === 'chronological' && <p className="mb-3 text-[11.5px] leading-relaxed text-muted-foreground">{t('filter.note.chronological')}</p>}
      <div className={gridClass}>{items.map((item, index) => (skeleton || shows(index) ? renderItem(item, index) : <CardSpace key={`space-${index}`} />))}</div>
      <div ref={loader} className="flex min-h-16 items-center justify-center pt-3">
        {loading && !failed && <ZSpinner />}
        {failed && <AutoRetry compact id={`${id}:more`} onRetry={retry} reason={t('autoRetry.reasonNetwork')} maxAttempts={3} />}
        {done && !loading && <p className="text-xs text-muted-foreground">{endText || t('discover.endOfResults')}</p>}
        {canLoad && <button type="button" onClick={more} className="h-11 rounded-xl border border-border/50 px-5 text-[12.5px] font-bold text-muted-foreground">{t('filter.keepLookingBtn')}</button>}
      </div>
    </>
  );
}
