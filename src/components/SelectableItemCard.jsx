import { Check, Heart } from 'lucide-react';
import Volume, { VolumeText, countLabel, releaseLabel } from './media/Volume';
import { LIBRARY_STATUS_KEYS } from './media/LibraryMark';
import { LIBRARY_MARK_META } from '../lib/libraryMarks';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { useSelectable } from '../lib/multiSelect';
import { isMouseEvent } from '../lib/pointerKind';
import { getDisplayStatus } from '../lib/smartStatus';
import { resolveWorkStatus } from '../lib/workStatus';
import { useContinueIndex } from '../lib/continueIndex';
import { believableTotal } from '../lib/cardFacts';
import { useLang } from '../lib/i18n';
import { detailPathFor, workIdFor } from '../lib/workId';
import { comixInfoFor } from '../lib/libraryUpdater';
import { typeLabelAr } from '../lib/workKind';
import { releaseMoment } from '../lib/countdown';
import { CountdownText } from './media/Countdown';

export default function SelectableItemCard({
  item, index = 0, isFav, onClick, onFavorite,
  section = 'anime',
}) {
  const { t, lang, dir } = useLang();
  const display = getDisplayStatus(item);
  const publication = resolveWorkStatus({
    type: section === 'manga' ? 'manga' : 'anime',
    item,
  });
  const statusColor = display.color || '#6b7280';
  const shortLabel = lang === 'en'
    ? (/لاحقاً/.test(display.label || '') ? t('library.status.planned') : '')
    : LIBRARY_MARK_META[display.label]?.short;
  const statusLabel = display.label
    ? shortLabel || t(LIBRARY_STATUS_KEYS[display.label] || display.label)
    : t('library.status.all');
  // Do not say the same word twice (an unstarted work is «قريباً» in both).
  const status = publication && t(publication.labelKey) !== statusLabel ? publication : null;
  const typeLabel = typeLabelAr(item, lang);

  // In your own library the card says how far you are, not only how long it is.
  const place = useContinueIndex().get(`${section}:${item.malId}`);
  const unit = section === 'manga' ? 'chapter' : 'episode';
  const total = Number(section === 'manga' ? item.chapters : item.episodes) || 0;
  const at = Number(place?.number) || 0;
  const showPlace = at > 0 && display.label !== 'مكتمل';
  const outOf = showPlace ? believableTotal(at, total, place.episodesTotal, place.chaptersTotal) : null;
  const moment = showPlace ? null : releaseMoment(item);
  const main = moment ? <CountdownText moment={moment} /> : showPlace
    ? (outOf ? <span dir="ltr" className="obi-place">{at} / {outOf}</span> : <span className="obi-place">{releaseLabel(at, unit, lang)}</span>)
    : total ? countLabel(total, unit, lang) : null;

  const pick = useSelectable([{ item, section }]);
  const { selecting } = pick;
  const selected = pick.state === 'all';
  // Touch: hold for the actions sheet; while selecting, hold for a range.
  const lp = useLongPress(() => { if (selecting) pick.rangeTo(); else openQuickActions(item, section); });

  const menuWorkId = workIdFor(item);
  const detailPath = menuWorkId ? detailPathFor(section, menuWorkId) : null;
  const openInNewTab = () => { if (detailPath) window.open(detailPath, '_blank', 'noopener,noreferrer'); };
  const handleClick = (e) => {
    if (!detailPath && item.comixUrl && !selecting) { window.open(item.comixUrl, '_blank', 'noopener,noreferrer'); return; }
    if (e?.shiftKey) pick.rangeTo();
    else if (selecting) pick.toggle();
    else if ((e?.metaKey || e?.ctrlKey) && detailPath) { e.preventDefault(); openInNewTab(); }
    else onClick?.();
  };

  return (
    <div
      {...pick.cardProps}
      onClick={lp.wrapClick(handleClick)}
      onPointerDown={lp.onPointerDown}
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
        window.dispatchEvent(new CustomEvent('zord-context-menu', {
          detail: { item, section, selectItem: item, path: detailPath, x: e.clientX, y: e.clientY },
        }));
      }}
      dir={dir}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === 'Enter') handleClick(e); }}
      data-selected={selected ? '' : undefined}
      className={`vol-card vol-press group relative min-w-0 cursor-pointer select-none ${index < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={index < 12 ? { animationDelay: `${Math.min(index * 0.03, 0.3)}s` } : undefined}
    >
      <Volume
        image={item.imageUrl || comixInfoFor(item.id)?.cover || ''}
        title={item.title}
        tone={statusColor}
        soon={publication?.code === 'UPCOMING'}
        tab={selecting ? null : statusLabel}
        score={item.score}
        main={main}
        progress={outOf ? Math.min(100, (at / outOf) * 100) : null}
      >
        {selecting ? (
          <span className="vol-check" data-on={selected ? '' : undefined}>
            {selected && <Check size={14} strokeWidth={3.5} />}
          </span>
        ) : (
          <span
            role="checkbox"
            tabIndex={-1}
            aria-checked={false}
            aria-label={t('multiSelectBar.select')}
            title={t('multiSelectBar.select')}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) pick.rangeTo(); else pick.toggle(); }}
            className="vol-check zord-mouse-only !top-7 cursor-pointer opacity-0 transition-opacity group-hover:opacity-100 hover:!border-neon"
          />
        )}
        {onFavorite && !selecting ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onFavorite(); }}
            aria-label={t('animeDetail.aria.favorite')}
            aria-pressed={!!isFav}
            className="vol-btn"
          >
            <span><Heart size={13} className={isFav ? 'fill-crimson text-crimson' : 'text-white'} /></span>
          </button>
        ) : null}
      </Volume>
      <VolumeText title={item.title} status={status} type={typeLabel} item={item} section={section} />
    </div>
  );
}
