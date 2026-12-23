import { useEffect, useMemo, useState } from 'react';
import { Star, CheckCircle2 } from 'lucide-react';
import { useLongPress } from '@/hooks/useLongPress';
import { useMultiSelect, startMultiSelect } from '@/lib/multiSelect';
import { useLibraryIndex, libraryKey } from '@/lib/libraryMarks';
import LibraryMark from './LibraryMark';
import { useLang } from '@/lib/i18n';
import { detailPathFor, workIdFor } from '@/lib/workId';
import { cardRelease } from '@/lib/cardRelease';
import { movieRuntime } from '@/lib/movieMeta';
import { resolveWorkStatus } from '@/lib/workStatus';

/**
 * THE work card used on every page (Home rows, Discover, sections, Seasons,
 * Latest, Schedule, Chrono Drop, Favorites), so a work looks the same
 * everywhere: 2:3 poster with rounded corners, score bottom-left, a badge
 * top-right, and the title + one meta line under the poster.
 * Respects the Appearance settings (data-score / data-card-title).
 */
export default function PosterCard({
  image,
  title,
  meta,
  score,
  topRight,
  topLeft,
  bottomRight = null,
  isNew = false,
  newLabel = null,
  selected = false,
  selectionMode = false,
  index = 0,
  onClick,
  onToggle = null,
  onLongPress,
  selectItem,
  selectSection,
  onPointerDown,
  onImageError,
  overlayTitle = false,
  release = null,
  libraryId = null,
  librarySection = 'anime',
  contextItem = null,
  className = '',
}) {
  const { t, lang } = useLang();
  const ms = useMultiSelect();
  const libIndex = useLibraryIndex();
  const markEntry = libraryId ? libIndex.get(libraryKey(librarySection, libraryId)) : null;
  const globalOn = ms.active && !!selectItem;
  const isSel = selected || (globalOn && ms.has(selectItem, selectSection));
  const lp = useLongPress(
    () => { if (!ms.active) onLongPress?.(); },
    450,
    selectItem && !selectionMode ? () => { if (!ms.active) startMultiSelect(selectItem, selectSection); } : null,
  );
  const label = title || '?';
  const cardSection = selectSection || librarySection;
  const isMovieCard = cardSection !== 'manga' && !!(selectItem && (
    selectItem.type === 'Movie' || selectItem.type === 'MOVIE' || selectItem.format === 'MOVIE'
  ));
  const movieDuration = isMovieCard && selectItem?.duration
    ? movieRuntime(selectItem.duration, lang)
    : '';
  const autoMovieBadge = isMovieCard ? t('movies.badge') : null;
  const menuItem = contextItem || selectItem;
  const airingStatus = useMemo(() => resolveWorkStatus({
    type: cardSection === 'manga' ? 'manga' : 'anime',
    item: menuItem,
    bundle: selectItem?.bundle || null,
  }), [cardSection, menuItem, selectItem?.bundle]);
  const statusLabel = airingStatus ? t(airingStatus.labelKey) : '';
  const STATUS_TONE = {
    ONGOING: '#5eead4', FINISHED: '#d4d4d8', UPCOMING: '#7dd3fc',
    ON_HIATUS: '#fcd34d', CANCELLED: '#fda4af',
  };
  const statusTone = airingStatus ? (STATUS_TONE[airingStatus.code] || '#d4d4d8') : '';
  // A cover whose URL is dead must show the initial, never an empty dark box.
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setBroken(false); }, [image]);

  const menuWorkId = menuItem?.workId || workIdFor(menuItem) || libraryId;
  // Cards outside Latest have no explicit release prop. Derive the latest
  // chapter/episode (or total count) so every page ends with the same line.
  const autoLatest = release?.number == null ? cardRelease(menuItem, selectSection || librarySection) : null;
  const detailPath = menuWorkId
    ? (isMovieCard ? `/movies/${menuWorkId}` : detailPathFor(selectSection, menuWorkId))
    : null;
  const openInNewTab = () => {
    if (detailPath) window.open(detailPath, '_blank', 'noopener,noreferrer');
  };

  const handleClick = (e) => {
    if (selectionMode) onToggle?.();
    else if (globalOn) ms.toggle(selectItem, selectSection);
    else if (e?.shiftKey && selectItem) {
      // Mouse/keyboard shortcut: Shift+click starts or extends selection.
      startMultiSelect(selectItem, selectSection);
    } else if ((e?.metaKey || e?.ctrlKey) && detailPath) {
      e.preventDefault();
      openInNewTab();
    } else onClick?.();
  };

  return (
    <div
      className={`group relative min-w-0 ${index < 12 ? 'zord-card-in' : 'zord-card-fade'} ${className}`}
      style={{
        ...(index < 12 ? { animationDelay: `${Math.min(index * 0.03, 0.3)}s` } : {}),
        ...(markEntry ? { '--library-tone': markEntry.color } : {}),
      }}
    >
      <button
        type="button"
        onClick={lp.wrapClick(handleClick)}
        onPointerDown={(e) => { lp.onPointerDown(); onPointerDown?.(e); }}
        onPointerMove={(e) => { if (e.buttons === 1) lp.onPointerLeave(); }}
        onPointerUp={lp.onPointerUp}
        onPointerLeave={lp.onPointerLeave}
        onPointerCancel={lp.onPointerCancel}
        onAuxClick={(e) => {
          if (e.button !== 1 || selectionMode || globalOn || !detailPath) return;
          e.preventDefault();
          openInNewTab();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (selectionMode || globalOn) return;
          if (menuItem) {
            window.dispatchEvent(new CustomEvent('zord-context-menu', {
              detail: { item: menuItem, section: selectSection, path: detailPath, x: e.clientX, y: e.clientY },
            }));
          } else if (onLongPress) {
            onLongPress();
          }
        }}
        className="block w-full text-right active:scale-[0.96] transition-transform duration-100"
      >
        <div
          className={`relative aspect-[2/3] overflow-hidden rounded-2xl bg-muted/30 transition-colors ${
            isSel ? 'border-2 border-neon ring-2 ring-neon/60' : markEntry ? 'border-2' : 'border border-border/40 zord-card-frame'
          }`}
          style={markEntry && !isSel ? { borderColor: markEntry.color, boxShadow: `0 0 0 1px ${markEntry.color}77, 0 0 20px ${markEntry.color}33` } : undefined}
        >
          {image && !broken ? (
            <>
              <img
                src={image}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                draggable={false}
                onLoad={() => setLoaded(true)}
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-xl"
              />
              <img
                src={image}
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
                onLoad={() => setLoaded(true)}
                onError={(e) => { setBroken(true); onImageError?.(e); }}
                className={`zord-card-art relative h-full w-full object-contain transition-[opacity,transform] duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
              />
              {!loaded && <span className="shimmer absolute inset-0" aria-hidden="true" />}
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <span className="text-2xl font-black text-muted-foreground/25">{label.charAt(0)}</span>
            </div>
          )}

          <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent ${overlayTitle ? 'h-2/3' : 'h-1/3'}`} />

          {markEntry ? (
            <div className={`absolute ${(selectionMode || globalOn) ? 'top-7' : 'top-1.5'} left-1.5 z-[2]`}>
              <LibraryMark entry={markEntry} />
            </div>
          ) : null}

          {(topRight || autoMovieBadge || statusLabel) ? (
            <div className="absolute top-1.5 right-1.5 flex flex-col items-end gap-1 max-w-[86%]">
              {(topRight || autoMovieBadge) ? (
                <div className="rounded-md px-1.5 py-0.5 flex items-center gap-1 text-[9.5px] font-black leading-none bg-black/80 text-white">
                  {topRight || autoMovieBadge}
                </div>
              ) : null}
              {statusLabel ? (
                <div className="rounded-md px-1.5 py-0.5 flex items-center gap-1 text-[8.5px] font-black leading-none border backdrop-blur-sm"
                  style={{ color: statusTone, borderColor: `${statusTone}66`, background: `${statusTone}1f` }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: statusTone }} />
                  {statusLabel}
                </div>
              ) : null}
            </div>
          ) : null}

          {topLeft && !markEntry && !selectionMode && !globalOn ? (
            <div className="absolute top-1.5 left-1.5 max-w-[78%] truncate rounded-md border border-white/10 bg-black/75 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white/85 backdrop-blur-sm">
              {topLeft}
            </div>
          ) : null}

          {isNew && (
            <span
              className={`absolute right-1.5 text-[9.5px] font-black px-1.5 py-0.5 rounded-md leading-none ${topRight ? 'top-7' : 'top-1.5'}`}
              style={{ background: 'rgb(var(--neon-rgb))', color: 'hsl(var(--primary-foreground))' }}
            >
              {newLabel ?? t('poster.new')}
            </span>
          )}

          {(selectionMode || globalOn) && (
            <div className={`absolute top-1.5 left-1.5 w-5 h-5 rounded-full flex items-center justify-center border-2 ${isSel ? 'border-neon bg-neon' : 'border-white/60 bg-black/40'}`}>
              {isSel && <CheckCircle2 size={12} className="text-black" fill="currentColor" />}
            </div>
          )}

          {selectItem && !selectionMode && !globalOn && (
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
                startMultiSelect(selectItem, selectSection);
              }}
              className="zord-mouse-only absolute left-1.5 top-1.5 z-[3] hidden h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-white/35 bg-black/55 text-transparent opacity-0 pointer-events-none backdrop-blur-sm transition-all group-hover:pointer-events-auto group-hover:opacity-100 hover:border-neon hover:bg-black/80 lg:flex"
            >
              {isSel && <CheckCircle2 size={13} className="text-neon" fill="currentColor" />}
            </span>
          )}

          {score ? (
            <div data-score className="absolute bottom-1.5 left-1.5 rounded-md px-1.5 py-0.5 flex items-center gap-0.5 bg-black/80">
              <Star size={9} className="text-yellow-400" fill="currentColor" />
              <span className="text-[10px] font-black text-white leading-none">{Number(score) ? Number(score).toFixed(1) : score}</span>
            </div>
          ) : null}

          {release?.number !== null && release?.number !== undefined && release?.number !== '' ? (
            <div className="absolute bottom-1.5 right-1.5 flex flex-col items-end gap-1 max-w-[80%]">
              {release.label ? (
                <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black leading-none border ${
                  release.tone === 'finale' ? 'bg-amber-400/90 text-black border-amber-300'
                    : release.tone === 'prologue' ? 'bg-red-500/90 text-white border-red-400'
                      : 'bg-black/70 text-white border-white/20'
                }`}>
                  {release.label}
                </span>
              ) : null}
              <span dir="ltr" className="rounded-md px-1.5 py-0.5 text-[10px] font-black leading-none bg-black/85 text-white border border-white/15">
                {release.unit} {release.number}
              </span>
            </div>
          ) : null}

          {bottomRight || movieDuration ? (
            <div className="absolute bottom-1.5 right-1.5 rounded-md px-1.5 py-0.5 text-[9.5px] font-black leading-none bg-black/80 text-white">
              {bottomRight || movieDuration}
            </div>
          ) : null}

          {overlayTitle && (
            <div className="absolute inset-x-0 bottom-0 p-2 pb-7">
              <p className="text-[12px] font-black text-white leading-snug line-clamp-2" dir="auto">{label}</p>
            </div>
          )}
        </div>

        {!overlayTitle && (
          <div data-card-title className={`pt-1.5 px-0.5 ${markEntry ? 'mt-1 rounded-b-2xl border px-2 pb-1.5 pt-2' : ''}`}
            style={markEntry ? {
              borderColor: `${markEntry.color}55`,
              borderTopColor: `${markEntry.color}33`,
              background: `linear-gradient(180deg, ${markEntry.color}18, ${markEntry.color}0a)`,
            } : undefined}>
            <p className="text-[11.5px] font-bold text-foreground leading-snug line-clamp-2" dir="auto">{label}</p>
            {meta ? <p className="text-[10px] text-muted-foreground/85 mt-0.5 truncate">{meta}</p> : null}
            {autoLatest ? (
              <p data-card-latest className="text-[9.5px] font-bold text-neon/80 mt-0.5 truncate">
                {t(autoLatest.isTotal
                  ? (autoLatest.kind === 'manga' ? 'poster.chapters' : 'poster.episodes')
                  : (autoLatest.kind === 'manga' ? 'poster.latestChapter' : 'poster.latestEpisode'))}
                <span dir="ltr" className="tabular-nums"> {autoLatest.number}</span>
              </p>
            ) : null}
            {release?.date ? (
              <p className="mt-0.5 flex items-center gap-1 truncate text-[9.5px] text-muted-foreground/65">
                <span dir="auto">{release.date}</span>
                {release.relative ? <span className="text-white/35">•</span> : null}
                {release.relative ? <span dir="auto" className="text-primary/75">{release.relative}</span> : null}
              </p>
            ) : null}
          </div>
        )}
      </button>
    </div>
  );
}
