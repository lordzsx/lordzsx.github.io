import { useState, useEffect } from 'react';
import { typeLabelAr } from '@/lib/workKind';
import { useNavigate } from 'react-router-dom';
import { discoverFeed } from '@/lib/anilist';
import { readFeed, writeFeed } from '@/lib/feedCache';
import { prefetchDetail } from '@/lib/prefetch';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import PosterCard from '@/components/media/PosterCard';
import SectionHeader from '@/components/media/SectionHeader';
import HScrollRow, { ROW_ITEM } from '@/components/media/HScrollRow';
import { RowSkeleton, ListEmpty, ListError } from '@/components/media/ListStates';

const TTL = 5 * 60 * 1000;
const TYPE_AR = { TV: 'مسلسل', TV_SHORT: 'قصير', MOVIE: 'فلم', OVA: 'أوفا', ONA: 'أونا', SPECIAL: 'خاصة' };

/**
 * A single Discover curated row: shared section header + shared poster cards.
 * Cached items render on the very first frame, then refresh silently; a failed
 * refresh keeps whatever is already on screen.
 */
export default function DiscoverSection({ mode, emoji, title, subtitle, type, fetchOpts }) {
  const navigate = useNavigate();
  const optsKey = JSON.stringify(fetchOpts || {});
  const cacheKey = `discover:${mode}:${type || 'anime'}:${optsKey}`;
  const navType = mode === 'airing' ? 'anime' : (type || 'anime');

  const [items, setItems] = useState(() => readFeed(cacheKey)?.data || []);
  const [loading, setLoading] = useState(() => !readFeed(cacheKey)?.data?.length);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    const cached = readFeed(cacheKey);
    if (cached?.data?.length) { setItems(cached.data); setLoading(false); }
    if (cached && Date.now() - cached.ts < TTL && reload === 0) return () => { alive = false; };

    discoverFeed(mode, 1, 12, { type, ...(fetchOpts || {}) })
      .then(r => {
        writeFeed(cacheKey, r.items);
        if (alive) { setItems(r.items); setLoading(false); setError(false); }
      })
      .catch(() => { if (alive) { setLoading(false); setError(true); } });
    return () => { alive = false; };
  }, [cacheKey, mode, type, optsKey, reload]);

  const retry = () => { setError(false); setLoading(true); setReload(n => n + 1); };

  const body = () => {
    if (items.length === 0 && loading) return <RowSkeleton />;
    if (items.length === 0 && error) return <ListError onRetry={retry} />;
    if (items.length === 0) {
      return <ListEmpty message="لا توجد أعمال في هذا القسم" actionLabel="استكشف" onAction={() => navigate('/discover')} />;
    }
    return (
      <HScrollRow>
        {items.map((it, i) => (
          <PosterCard
            key={`${it.mal_id || it._anilist_id || i}`}
            className={ROW_ITEM}
            index={i}
            image={getBestImage(it.images)}
            title={getDisplayTitle(it)}
            meta={typeLabelAr(it)}
            score={it.score}
            onPointerDown={() => { if (it.mal_id) prefetchDetail(navType, it.mal_id, it); }}
            onClick={() => it.mal_id && navigate(`/discover/${navType}/${it.mal_id}`)}
          />
        ))}
      </HScrollRow>
    );
  };

  return (
    <section className="mb-6" dir="rtl">
      <SectionHeader
        emoji={emoji}
        title={title}
        subtitle={subtitle}
        onViewAll={() => navigate(`/discover/section/${mode}${type ? `?type=${type}` : ''}`)}
      />
      {body()}
    </section>
  );
}