import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { discoverFeed } from '@/lib/anilist';
import { readFeed, writeFeed } from '@/lib/feedCache';
import WorkPoster from '@/components/media/WorkPoster';
import SectionHeader from '@/components/media/SectionHeader';
import HScrollRow, { ROW_ITEM } from '@/components/media/HScrollRow';
import { RowSkeleton, ListEmpty, ListError } from '@/components/media/ListStates';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';

/** Rows that answer a question about time say so on their cards. */
export const SECTION_CONTEXT = { airing: 'airing', upcoming: 'upcoming', gems: 'browse', recommended: 'browse' };

const TTL = 5 * 60 * 1000;

/**
 * A single Discover curated row: shared section header + shared poster cards.
 * Cached items render on the very first frame, then refresh silently; a failed
 * refresh keeps whatever is already on screen.
 */
export default function DiscoverSection({ mode, title, subtitle, type, fetchOpts }) {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const optsKey = JSON.stringify(fetchOpts || {});
  const cacheKey = `discover:${mode}:${type || 'anime'}:${optsKey}`;
  const navType = mode === 'airing' ? 'anime' : type === 'novel' ? 'manga' : (type || 'anime');

  const sectionRef = useRef(null);
  const [near, setNear] = useState(false);
  const [initialCache] = useState(() => readFeed(cacheKey));
  const [items, setItems] = useState(initialCache?.data || []);
  const [loading, setLoading] = useState(!initialCache?.data?.length);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);

  // Home stacks six of these below the hero. Fetching all six at once competes
  // with the visible hero/episode rows, so a row only requests data when it is
  // about to enter the viewport. Cached rows still paint immediately.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || near) return undefined;
    if (!('IntersectionObserver' in window)) { setNear(true); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) { setNear(true); io.disconnect(); }
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    let alive = true;
    const cached = readFeed(cacheKey);
    if (cached?.data?.length) { setItems(cached.data); setLoading(false); }
    if (!near) return () => { alive = false; };
    if (cached && Date.now() - cached.ts < TTL && reload === 0) return () => { alive = false; };

    discoverFeed(mode, 1, 12, { type, ...(fetchOpts || {}) })
      .then(r => {
        writeFeed(cacheKey, r.items);
        if (alive) { setItems(r.items); setLoading(false); setError(false); }
      })
      .catch(() => { if (alive) { setLoading(false); setError(true); } });
    return () => { alive = false; };
  }, [cacheKey, mode, type, optsKey, reload, near]);

  const retry = () => { setError(false); setLoading(true); setReload(n => n + 1); };
  const visible = useMemo(() => filterItems(items), [items]);

  const body = () => {
    if (visible.length === 0 && loading) return <RowSkeleton />;
    if (visible.length === 0 && error) return <ListError onRetry={retry} />;
    if (visible.length === 0) {
      return <ListEmpty message={t('discover.sectionEmpty')} actionLabel={t('nav.discover')} onAction={() => navigate('/discover')} />;
    }
    return (
      <HScrollRow>
        {visible.map((it, i) => (
          <div key={`${it.mal_id || it._anilist_id || i}`} className={ROW_ITEM}>
            <WorkPoster item={it} section={navType} index={i} context={SECTION_CONTEXT[mode]} rank={mode === 'trending' ? i + 1 : undefined} />
          </div>
        ))}
      </HScrollRow>
    );
  };

  return (
    <section ref={sectionRef} className="mb-6" dir={dir}>
      <SectionHeader
        title={title}
        subtitle={subtitle}
        onViewAll={() => navigate(`/discover/section/${mode}${type ? `?type=${type}` : ''}`)}
      />
      {body()}
    </section>
  );
}