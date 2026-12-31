import { useMemo } from 'react';
import { Check } from 'lucide-react';
import { useLongPress } from '@/hooks/useLongPress';
import { useSelectable } from '@/lib/multiSelect';
import { isMouseEvent } from '@/lib/pointerKind';
import { isBlocked, withSection } from '@/lib/contentFilter';
import { useLibraryEntry } from '@/lib/libraryMarks';
import { LIBRARY_ICONS, libraryLabel } from './LibraryMark';
import Volume, { Score, WorkBadges, VolumeText, countLabel, releaseLabel } from './Volume';
import { useLang } from '@/lib/i18n';
import { detailPathFor, moviePathFor, workIdFor } from '@/lib/workId';
import { cardRelease } from '@/lib/cardRelease';
import { movieRuntime } from '@/lib/movieMeta';
import { resolveWorkStatus } from '@/lib/workStatus';
import { releaseMoment } from '@/lib/countdown';
import { CountdownText } from './Countdown';

/**
 * THE work card used on every page (Home rows, Discover, sections, Seasons,
 * Latest, Schedule, Movies, Favorites), so a work looks the same everywhere:
 * a manga volume whose band carries the score and the latest number, with the
 * title, publication state and year under it.
 * `row` ({ lead, facts, note }) lays the same card out as a wide slip for pages
 * that are read down a list, like the schedule and search.
 * Respects the Appearance settings (data-score / data-card-title).
 */
export default function PosterCard(props) {
  // The last gate: whatever list a page was given, a banned work draws no card.
  const work = props.contextItem || props.selectItem;
  const section = props.selectSection || props.librarySection || 'anime';
  const banned = useMemo(() => !!work && isBlocked(withSection(work, section)), [work, section]);
  return banned ? null : <WorkCard {...props} />;
}

function WorkCard({
  image,
  title,
  meta,
  score,
  topRight,
  type,
  bottomRight = null,
  index = 0,
  onClick,
  onLongPress,
  selectItem,
  selectSection,
  onPointerDown,
  onImageError,
  live = false,
  progress = null,
  release = null,
  libraryId = null,
  librarySection = 'anime',
  contextItem = null,
  row = null,
  className = '',
}) {
  const { t, lang } = useLang();
  const markEntry = useLibraryEntry(librarySection, libraryId, contextItem || selectItem);
  const pick = useSelectable(selectItem ? [{ item: selectItem, section: selectSection || librarySection }] : []);
  const isSel = pick.state === 'all';
  // Touch: hold for the actions sheet; while selecting, hold for a range.
  const lp = useLongPress(() => { if (pick.selecting) pick.rangeTo(); else onLongPress?.(); });
  const label = title || '?';
  const cardSection = selectSection || librarySection;
  const isMovieCard = cardSection !== 'manga' && !!(selectItem && (
    selectItem.type === 'Movie' || selectItem.type === 'MOVIE' || selectItem.format === 'MOVIE'
  ));
  const movieDuration = isMovieCard && selectItem?.duration
    ? movieRuntime(selectItem.duration, lang)
    : '';
  const menuItem = contextItem || selectItem;
  const airingStatus = useMemo(() => resolveWorkStatus({
    type: cardSection === 'manga' ? 'manga' : 'anime',
    item: menuItem,
    bundle: selectItem?.bundle || null,
  }), [cardSection, menuItem, selectItem?.bundle]);

  const menuWorkId = menuItem?.workId || workIdFor(menuItem) || libraryId;
  // Cards outside Latest have no explicit release prop. Derive the latest
  // chapter/episode (or total count) so every page ends with the same line.
  const autoLatest = release?.number == null ? cardRelease(menuItem, selectSection || librarySection) : null;
  const hasReleaseNumber = release?.number !== null && release?.number !== undefined && release?.number !== '';
  const detailPath = menuWorkId
    ? (isMovieCard ? moviePathFor(menuWorkId) : detailPathFor(selectSection, menuWorkId))
    : null;
  const openInNewTab = () => {
    if (detailPath) window.open(detailPath, '_blank', 'noopener,noreferrer');
  };

  const handleClick = (e) => {
    if (e?.shiftKey && selectItem) pick.rangeTo(); // Shift+click starts or extends a selection
    else if (pick.selecting) pick.toggle();
    else if ((e?.metaKey || e?.ctrlKey) && detailPath) {
      e.preventDefault();
      openInNewTab();
    } else onClick?.();
  };

  const unit = cardSection === 'manga' ? 'chapter' : 'episode';
  // Whatever the page, an unreleased work with an announced day counts down to it.
  const moment = hasReleaseNumber ? null : releaseMoment(menuItem);
  const main = hasReleaseNumber
    ? releaseLabel(release.number, unit, lang)
    : moment ? <CountdownText moment={moment} /> : bottomRight || movieDuration || (autoLatest
      ? (autoLatest.isTotal ? countLabel : releaseLabel)(autoLatest.number, autoLatest.kind === 'manga' ? 'chapter' : 'episode', lang)
      : null);
  const { selecting } = pick;

  return (
    <div
      {...pick.cardProps}
      data-selected={isSel ? '' : undefined}
      className={`vol-card group relative min-w-0 ${row ? 'work-row' : ''} ${index < 12 ? 'zord-card-in' : 'zord-card-fade'} ${className}`}
      style={index < 12 ? { animationDelay: `${Math.min(index * 0.03, 0.3)}s` } : undefined}
    >
      <button
        type="button"
        onClick={lp.wrapClick(handleClick)}
        onPointerDown={(e) => { lp.onPointerDown(e); onPointerDown?.(e); }}
        onPointerMove={(e) => { if (e.buttons === 1) lp.onPointerLeave(); }}
        onPointerUp={lp.onPointerUp}
        onPointerLeave={lp.onPointerLeave}
        onPointerCancel={lp.onPointerCancel}
        onAuxClick={(e) => {
          if (e.button !== 1 || selecting || !detailPath) return;
          e.preventDefault();
          openInNewTab();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          // The menu belongs to the mouse. A held finger gets the actions sheet.
          if (selecting || !isMouseEvent(e)) return;
          if (menuItem) {
            window.dispatchEvent(new CustomEvent('zord-context-menu', {
              detail: { item: menuItem, section: cardSection, selectItem, path: detailPath, x: e.clientX, y: e.clientY },
            }));
          } else if (onLongPress) {
            onLongPress();
          }
        }}
        className="vol-press block w-full text-start"
      >
        <Volume
          image={image}
          title={label}
          onError={onImageError}
          tone={markEntry?.color}
          soon={airingStatus?.code === 'UPCOMING'}
          tab={selecting || row ? null : markEntry ? libraryLabel(markEntry, lang, t) : null}
          tabIcon={markEntry ? LIBRARY_ICONS[markEntry.icon] : undefined}
          corner={row ? null : topRight}
          score={row ? null : score}
          main={row ? (markEntry ? libraryLabel(markEntry, lang, t) : null) : main}
          live={live}
          progress={progress}
        >
          {selecting ? (
            <span className="vol-check" data-on={isSel ? '' : undefined}>
              {isSel && <Check size={14} strokeWidth={3.5} />}
            </span>
          ) : null}

          {selectItem && !selecting && (
            <span
              role="checkbox"
              tabIndex={-1}
              aria-checked={isSel}
              aria-label={t('multiSelectBar.select') || 'Select'}
              title={t('multiSelectBar.select') || 'Select'}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (event.shiftKey) pick.rangeTo(); else pick.toggle();
              }}
              className="vol-check zord-mouse-only !top-7 cursor-pointer opacity-0 transition-opacity group-hover:opacity-100 hover:!border-neon"
            />
          )}
        </Volume>

        {row ? (
          <span className="work-row-text">
            {row.lead ? <span className="work-row-lead" data-live={live ? '' : undefined}>{row.lead}</span> : null}
            <span className="vol-title zord-title" dir="auto">{label}</span>
            <WorkBadges status={airingStatus} type={type} item={menuItem} section={cardSection} />
            <span className="work-row-facts">
              <Score value={score} size={11} />
              {moment ? <span className="soon-text"><CountdownText moment={moment} /></span> : null}
              {row.facts?.filter(Boolean).map((fact) => <bdi key={fact}>{fact}</bdi>)}
            </span>
            {row.note ? <span className="work-row-note" dir="auto">{row.note}</span> : null}
          </span>
        ) : (
        <VolumeText title={label} status={airingStatus} type={type} item={menuItem} section={cardSection} meta={meta}>
          {release?.date ? (
            <span className="vol-meta">
              <span dir="auto" className={release.relative ? 'max-sm:hidden' : ''}>{release.date}</span>
              {release.relative ? <span dir="auto" className="text-primary">{release.relative}</span> : null}
            </span>
          ) : null}
        </VolumeText>
        )}
      </button>
    </div>
  );
}
