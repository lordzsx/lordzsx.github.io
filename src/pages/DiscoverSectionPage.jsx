import { useFirstScreen } from '@/hooks/useFirstScreen';
import { useState, useEffect, useRef, useCallback } from 'react';
import { CardSpace, VolumeSkeleton } from '@/components/media/Volume';
import { SECTION_CONTEXT } from '@/components/discover/DiscoverSection';
import WorkPoster from '@/components/media/WorkPoster';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { discoverFeed } from '@/lib/anilist';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import PageHead from '@/components/PageHead';
import { Suggestion } from '@/components/discover/ForYou';
import { ListError } from '@/components/media/ListStates';
import { useSuggestions } from '@/hooks/useSuggestions';
import AutoRetry from '@/components/AutoRetry';
import { ZSpinner } from '@/components/LogoLoader';

function sectionTitles(t) {
  return {
    trending: t('discoverSectionPage.title.trending'),
    recommended: t('forYou.startTitle'),
    gems: t('discoverSectionPage.title.gems'),
    airing: t('discoverSectionPage.title.airing'),
    upcoming: t('discoverSectionPage.title.upcoming'),
    top: t('discoverSectionPage.title.top'),
    new: t('discoverSectionPage.title.new'),
  };
}

function ForYouGrid({ list, state, retry }) {
  const { t } = useLang();
  const appearance = useAppearance();
  const grid = `grid ${gridColsClass(appearance.cardSize)} gap-x-2.5 gap-y-4 lg:gap-x-3.5`;
  if (state === 'error') return <ListError message={undefined} onRetry={retry} retryId="for-you:page" />;
  if (!list.length && state === 'ok') return <p className="py-24 text-center text-sm text-muted-foreground">{t('discoverSectionPage.noResults')}</p>;
  return (
    <div className={grid}>
      {list.length ? list.map((entry, i) => <Suggestion key={`${entry.section}:${entry.item.mal_id}`} entry={entry} index={i} />)
        : Array.from({ length: 12 }).map((_, i) => <VolumeSkeleton key={i} />)}
    </div>
  );
}

export default function DiscoverSectionPage() {
  const { mode } = useParams();
  return mode === 'recommended' ? <ForYouPage /> : <SectionPage />;
}

/** «مُقترح لك» in full; a reader with nothing rated or finished yet gets well-known works. */
function ForYouPage() {
  const { t, dir } = useLang();
  const navigate = useNavigate();
  useScrollRestoration('discover_section_foryou');
  const found = useSuggestions();
  if (found.state === 'empty') return <SectionPage />;
  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="page-x" style={{ paddingTop: 'calc(var(--safe-top) + 16px)' }}>
        <PageHead title={t('home.section.recommended')} note={t('forYou.note')} side={(
          <button type="button" onClick={() => navigate(-1)} className="page-icon" aria-label={t('backButton.back')}>
            <ChevronLeft size={20} strokeWidth={2.4} className={dir === 'ltr' ? 'rotate-180' : ''} />
          </button>
        )} />
      </div>
      <div className="page-x py-4"><ForYouGrid {...found} /></div>
    </div>
  );
}

/** Full-page view for a Discover curated section ("عرض الكل") — same ranking. */
function SectionPage() {
  const shows = useFirstScreen();
  const { t, dir } = useLang();
  const TITLES = sectionTitles(t);
  const appearance = useAppearance();
  const { mode } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  useScrollRestoration(`discover_section_${mode}`);
  const urlParams = new URLSearchParams(location.search);
  const type = mode === 'airing' ? 'anime' : (urlParams.get('type') || 'anime');
  const navType = mode === 'airing' ? 'anime' : type;

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const loaderRef = useRef(null);
  const seen = useRef(new Set());

  useEffect(() => {
    setLoading(true);
    seen.current = new Set();
    setItems([]);
    setPage(1);
    setHasMore(true);
    discoverFeed(mode, 1, 24, { type })
      .then(r => {
        const uni = filterItems(r.items).filter(it => { const k = String(it.mal_id); if (seen.current.has(k)) return false; seen.current.add(k); return true; });
        setItems(uni);
        setHasMore(r.hasNext);
        setPage(2);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [mode, type]);

  const [moreFailed, setMoreFailed] = useState(false);
  const loadMore = useCallback(async (force = false) => {
    if (loadingMore || (!force && (!hasMore || moreFailed))) return false;
    setLoadingMore(true);
    try {
      const r = await discoverFeed(mode, page, 24, { type });
      const uni = filterItems(r.items).filter(it => { const k = String(it.mal_id); if (seen.current.has(k)) return false; seen.current.add(k); return true; });
      setItems(prev => [...prev, ...uni]);
      setHasMore(r.hasNext);
      setPage(p => p + 1);
      return true;
    } catch { setMoreFailed(true); return false; } finally { setLoadingMore(false); }
  }, [mode, page, hasMore, loadingMore, type, moreFailed]);

  useEffect(() => {
    const el = loaderRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(e => { if (e[0].isIntersecting) loadMore(); }, { rootMargin: '600px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [loadMore]);

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="page-x" style={{ paddingTop: 'calc(var(--safe-top) + 16px)' }}>
        <PageHead
          title={mode === 'upcoming' ? <span className="soon-text">{TITLES.upcoming}</span> : TITLES[mode] || t('discoverSectionPage.title.default')}
          side={(
            <button type="button" onClick={() => navigate(-1)} className="page-icon" aria-label={t('backButton.back')}>
              <ChevronLeft size={20} strokeWidth={2.4} className={dir === 'ltr' ? 'rotate-180' : ''} />
            </button>
          )}
        />
      </div>

      <div className="page-x py-4">
        {loading ? (
          <div className={`grid ${gridColsClass(appearance.cardSize)} gap-2.5`}>
            {Array.from({ length: 12 }).map((_, i) => (
              <VolumeSkeleton key={i} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24">
            <p className="text-sm text-muted-foreground">{t('discoverSectionPage.noResults')}</p>
          </div>
        ) : (
          <>
            <div className={`grid ${gridColsClass(appearance.cardSize)} gap-2.5 lg:gap-3.5`}>
              {items.map((it, i) => (!shows(i) ? <CardSpace key={`space-${i}`} /> :
                <WorkPoster key={`${it.mal_id || it._anilist_id || i}`} item={it} section={navType} index={i} context={SECTION_CONTEXT[mode]} rank={mode === 'trending' ? i + 1 : undefined} />
              ))}
            </div>
            <div ref={loaderRef} className="h-12 flex items-center justify-center mt-2">
              {loadingMore && <ZSpinner />}
              {moreFailed && !loadingMore && (
                <AutoRetry
                  compact
                  id={`discover-section:more:${mode}:${type}`}
                  onRetry={() => { setMoreFailed(false); return loadMore(true); }}
                  reason={t('autoRetry.reasonNetwork')}
                  maxAttempts={3}
                />
              )}
              {!hasMore && items.length > 0 && <p className="text-xs text-muted-foreground">{t('discoverSectionPage.allLoaded')}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}