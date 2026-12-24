import { useNavigate } from 'react-router-dom';
import PosterCard from './PosterCard';
import { cardFacts, genreNames } from '@/lib/cardFacts';
import { countLabel } from './Volume';
import { getDisplayTitle } from '@/lib/titleSystem';
import { getBestImage } from '@/lib/imageUtils';
import { prefetchDetail } from '@/lib/prefetch';
import { openQuickActions } from '@/lib/quickActions';
import { normalizeWorkType, typeLabelAr } from '@/lib/workKind';
import { detailPathFor } from '@/lib/workId';
import { useLang } from '@/lib/i18n';

const yearOf = (item) => item.year || item.aired?.prop?.from?.year || item.published?.prop?.from?.year
  || String(item.aired?.from || item.published?.from || '').slice(0, 4) || '';

/**
 * A work (Jikan/AniList-shaped item) as the shared card: tap opens the work
 * page instantly (preview + prefetch), press-and-hold opens quick actions.
 *
 * context  why the reader is on this page; picks the facts (see cardFacts.js)
 * rank     the work's place in a ranked list
 * layout   'row' for pages read as a list
 */
export default function WorkPoster({ item, section = 'anime', index = 0, meta, topRight, bottomRight, isNew, newLabel, onClick, context, rank, layout }) {
  const navigate = useNavigate();
  const { lang } = useLang();
  if (!item) return null;
  const type = section === 'manga' ? 'manga' : 'anime';
  const workType = type === 'manga' ? typeLabelAr(item, lang) : normalizeWorkType(item, type);
  const isMovie = type === 'anime' && workType === 'Movie';
  const workId = item.workId || item.mal_id || item.malId;
  const year = yearOf(item);
  const facts = cardFacts({ ...item, year }, context, lang);
  const count = isMovie ? null : type === 'manga' ? item.chapters : item.episodes;
  const row = layout === 'row' ? {
    facts: [workType, year, count ? countLabel(count, type === 'manga' ? 'chapter' : 'episode', lang) : '', item.studios?.[0]?.name || item.authors?.[0]?.name],
    note: genreNames(item, lang, 3).join(lang === 'en' ? ', ' : '، '),
  } : null;
  return (
    <PosterCard
      image={getBestImage(item.images)}
      title={getDisplayTitle(item)}
      meta={meta !== undefined ? meta : facts.meta}
      score={item.score}
      topLeft={workType || null}
      topRight={topRight !== undefined ? topRight : rank ? <span className="vol-rank" dir="ltr">{rank}</span> : null}
      bottomRight={bottomRight ?? facts.main}
      showStatus={facts.status}
      row={row}
      isNew={isNew}
      newLabel={newLabel}
      index={index}
      onPointerDown={() => { if (workId && /^\d+$/.test(String(workId))) prefetchDetail(type, workId, item); }}
      onLongPress={() => openQuickActions(item, type)}
      selectItem={item}
      selectSection={type}
      libraryId={workId}
      librarySection={type}
      onClick={onClick || (() => {
        if (workId) { navigate(isMovie ? `/movies/${workId}` : detailPathFor(type, workId)); return; }
        if (item.aniListId) navigate(`/discover/${type}/al/${item.aniListId}`);
      })}
    />
  );
}
