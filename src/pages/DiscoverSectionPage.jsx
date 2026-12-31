import { useState, useEffect, useRef, useCallback } from 'react';
import { VolumeSkeleton } from '@/components/media/Volume';
import { SECTION_CONTEXT } from '@/components/discover/DiscoverSection';
import WorkPoster from '@/components/media/WorkPoster';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Loader2, ChevronLeft } from 'lucide-react';
import { discoverFeed } from '@/lib/anilist';
import { getSection } from '@/lib/storage';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import PageHead from '@/components/PageHead';
import AutoRetry from '@/components/AutoRetry';

function sectionTitles(t) {
  return {
    trending: t('discoverSectionPage.title.trending'),
    recommended: t('discoverSectionPage.title.recommended'),
    gems: t('discoverSectionPage.title.gems'),
    airing: t('discoverSectionPage.title.airing'),
    upcoming: t('discoverSectionPage.title.upcoming'),
    top: t('discoverSectionPage.title.top'),
    new: t('discoverSectionPage.title.new'),
  };
}

function topGenre(items) {
  const m = {};
  items.forEach(it => (it.genre || '').split(',').map(g => g.trim()).filter(Boolean).forEach(g => { m[g] = (m[g] || 0) + 1; }));
  const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

/** Full-page view for a Discover curated section ("عرض الكل") — same ranking. */
export default function DiscoverSectionPage() {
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

  const buildOpts = useCallback(() => {
    if (mode !== 'recommended') return { type };
    const all = [...getSection('anime'), ...getSection('manga')];
    return { type, excludeIds: new Set(all.map(i => String(i.malId)).filter(Boolean)), genre: topGenre(all) };
  }, [mode, type]);

  useEffect(() => {
    setLoading(true);
    seen.current = new Set();
    setItems([]);
    setPage(1);
    setHasMore(true);
    discoverFeed(mode, 1, 24, buildOpts())
      .then(r => {
        const uni = filterItems(r.items).filter(it => { const k = String(it.mal_id); if (seen.current.has(k)) return false; seen.current.add(k); return true; });
        setItems(uni);
        setHasMore(r.hasNext);
        setPage(2);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [mode, type, buildOpts]);

  const [moreFailed, setMoreFailed] = useState(false);
  const loadMore = useCallback(async (force = false) => {
    if (loadingMore || (!force && (!hasMore || moreFailed))) return false;
    setLoadingMore(true);
    try {
      const r = await discoverFeed(mode, page, 24, buildOpts());
      const uni = filterItems(r.items).filter(it => { const k = String(it.mal_id); if (seen.current.has(k)) return false; seen.current.add(k); return true; });
      setItems(prev => [...prev, ...uni]);
      setHasMore(r.hasNext);
      setPage(p => p + 1);
      return true;
    } catch { setMoreFailed(true); return false; } finally { setLoadingMore(false); }
  }, [mode, page, hasMore, loadingMore, buildOpts, moreFailed]);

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
              {items.map((it, i) => (
                <WorkPoster key={`${it.mal_id || it._anilist_id || i}`} item={it} section={navType} index={i} context={SECTION_CONTEXT[mode]} rank={mode === 'trending' ? i + 1 : undefined} />
              ))}
            </div>
            <div ref={loaderRef} className="h-12 flex items-center justify-center mt-2">
              {loadingMore && <Loader2 size={18} className="text-primary animate-spin" />}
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