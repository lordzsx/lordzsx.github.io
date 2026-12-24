import { Check, Heart } from 'lucide-react';
import Volume, { VolumeText, countLabel } from './media/Volume';
import { LIBRARY_STATUS_KEYS } from './media/LibraryMark';
import { LIBRARY_MARK_META } from '../lib/libraryMarks';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { startMultiSelect } from '../lib/multiSelect';
import { getDisplayStatus } from '../lib/smartStatus';
import { resolveWorkStatus } from '../lib/workStatus';
import { useLang } from '../lib/i18n';
import { detailPathFor, workIdFor } from '../lib/workId';
import { normalizeWorkType, typeLabelAr } from '../lib/workKind';

export default function SelectableItemCard({
  item, index = 0, isFav, onClick, onFavorite, onDelete,
  selectionMode, selected, onSelect, onLongPress,
  section = 'anime',
}) {
  const { t, lang, dir } = useLang();
  const display = getDisplayStatus(item);
  const publication = resolveWorkStatus({
    type: section === 'manga' ? 'manga' : 'anime',
    item,
  });
  const statusColor = display.color || '#6b7280';
  const shortLabel = lang === 'en' ? '' : LIBRARY_MARK_META[display.label]?.short;
  const statusLabel = display.label
    ? shortLabel || t(LIBRARY_STATUS_KEYS[display.label] || display.label)
    : t('library.status.all');
  // Do not say the same word twice (an unstarted work is «قريباً» in both).
  const status = publication && t(publication.labelKey) !== statusLabel ? publication : null;
  const typeLabel = section === 'manga' ? typeLabelAr(item) : normalizeWorkType(item, 'anime');

  const lp = useLongPress(
    () => { if (!selectionMode) openQuickActions(item, section); },
    450,
    () => { if (selectionMode) return; if (onLongPress) { window.dispatchEvent(new CustomEvent('zord-multiselect-close')); onLongPress(item); } else startMultiSelect(item, section); },
  );

  const menuWorkId = workIdFor(item);
  const detailPath = menuWorkId ? detailPathFor(section, menuWorkId) : null;
  const openInNewTab = () => { if (detailPath) window.open(detailPath, '_blank', 'noopener,noreferrer'); };
  const handleClick = (e) => {
    if (selectionMode) onSelect?.(item.id, false);
    else if ((e?.metaKey || e?.ctrlKey) && detailPath) { e.preventDefault(); openInNewTab(); }
    else onClick?.();
  };

  return (
    <div
      onClick={lp.wrapClick(handleClick)}
      onPointerDown={lp.onPointerDown}
      onPointerMove={(e) => { if (e.buttons === 1) lp.onPointerLeave(); }}
      onPointerUp={lp.onPointerUp}
      onPointerLeave={lp.onPointerLeave}
      onPointerCancel={lp.onPointerCancel}
      onAuxClick={(e) => {
        if (e.button !== 1 || selectionMode || !detailPath) return;
        e.preventDefault();
        openInNewTab();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (selectionMode) return;
        window.dispatchEvent(new CustomEvent('zord-context-menu', {
          detail: { item, section, path: detailPath, x: e.clientX, y: e.clientY },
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
        image={item.imageUrl}
        title={item.title}
        tone={statusColor}
        tab={selectionMode ? null : statusLabel}
        score={item.score}
        main={item.episodes
          ? countLabel(item.episodes, 'episode', lang)
          : item.chapters ? countLabel(item.chapters, 'chapter', lang) : null}
      >
        {selectionMode ? (
          <span className="vol-check" data-on={selected ? '' : undefined}>
            {selected && <Check size={14} strokeWidth={3.5} />}
          </span>
        ) : null}
        {onFavorite && !selectionMode ? (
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
      <VolumeText title={item.title} status={status} meta={typeLabel} />
    </div>
  );
}
