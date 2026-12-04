import { useMemo } from 'react';
import { getSection } from '@/lib/storage';
import DiscoverSection from './DiscoverSection';

/** Top library genre (English name — AniList uses English genre names). */
function topGenre(items) {
  const m = {};
  items.forEach(it => (it.genre || '').split(',').map(g => g.trim()).filter(Boolean).forEach(g => { m[g] = (m[g] || 0) + 1; }));
  const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

/**
 * The four curated Discover sections in their fixed, non-reorderable order
 * (Part 21): Trending → Recommended → Hidden Gems → Airing Now. "Airing Now"
 * is anime-only (Part 26) so it is hidden under the manga toggle.
 */
export default function DiscoverSections({ type }) {
  // Recommended excludes ANY work already in the user's library (Part 24),
  // across both anime and manga, and is personalized by the top genre.
  const { excludeIds, genre } = useMemo(() => {
    const all = [...getSection('anime'), ...getSection('manga')];
    return {
      excludeIds: new Set(all.map(i => String(i.malId)).filter(Boolean)),
      genre: topGenre(all),
    };
  }, []);

  return (
    <div className="mb-4">
      <DiscoverSection mode="trending"    emoji="🔥" title="الرائج الآن"  type={type} />
      <DiscoverSection mode="recommended" emoji="✨" title="مُقترح لك"    type={type} fetchOpts={{ excludeIds, genre }} />
      <DiscoverSection mode="gems"        emoji="💎" title="جواهر خفية"  type={type} />
      {type !== 'manga' && (
        <DiscoverSection mode="airing"    emoji="📺" title="يُعرض الآن"   type={type} />
      )}
    </div>
  );
}