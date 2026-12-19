import { useEffect, useRef, useState } from 'react';
import { typeLabelAr } from '@/lib/workKind';
import { useNavigate } from 'react-router-dom';
import { getBestImage } from '@/lib/imageUtils';
import { jikanGet } from '@/lib/jikan';
import { getDisplayTitle } from '@/lib/titleSystem';
import { useNewBadge } from '@/lib/newBadge';
import { openQuickActions } from '@/lib/quickActions';
import { prefetchDetail } from '@/lib/prefetch';
import PosterCard from '@/components/media/PosterCard';
import { useLang } from '../../lib/i18n';
import { detailPathFor } from '@/lib/workId';

/**
 * The card used by every Latest page (episodes, new works, following).
 * It is the shared PosterCard, so it looks identical to Home / Discover / Seasons.
 */
export default function ReleaseCard({ item, section = 'anime', badge = null, badgeKey, index = 0, onClick }) {
  const navigate = useNavigate();
  const { lang } = useLang();
  const malId = item.mal_id || item.malId;
  const image = getBestImage(item.images) || item.imageUrl;
  // A MangaDex cover that fails to load falls back to the Jikan/AniList cover
  // looked up by the work's MAL id.
  const [imgSrc, setImgSrc] = useState(image);
  const fallbackRef = useRef(false);
  useEffect(() => { setImgSrc(image); fallbackRef.current = false; }, [image]);
  const handleImgError = async () => {
    // A non-MAL work's "malId" is an al:<id> workId, not something Jikan can
    // look up -- skip the doomed network call and just keep the placeholder.
    if (fallbackRef.current || !malId || !/^\d+$/.test(String(malId))) return;
    fallbackRef.current = true;
    try {
      const json = await jikanGet(`/${section === 'manga' ? 'manga' : 'anime'}/${malId}`);
      const fb = getBestImage(json?.data?.images);
      if (fb) setImgSrc(fb);
    } catch { /* keep the letter placeholder */ }
  };
  const isNew = useNewBadge(badgeKey);

  const open = () => {
    if (onClick) return onClick(item);
    if (malId) {
      navigate(detailPathFor(section, malId), {
        state: { autoTab: section === 'anime' ? 'episodes' : 'chapters' },
      });
    }
  };

  const meta = [typeLabelAr(item, lang), item.year].filter(Boolean).join(' • ');

  return (
    <PosterCard
      index={index}
      image={imgSrc}
      onImageError={handleImgError}
      title={getDisplayTitle(item) || item.title}
      meta={meta}
      score={item.score}
      topRight={badge}
      isNew={isNew}
      onPointerDown={() => { if (malId) prefetchDetail(section, malId); }}
      onClick={open}
      onLongPress={() => openQuickActions(item, section)}
      selectItem={item}
      selectSection={section}
      libraryId={malId}
      librarySection={section}
    />
  );
}