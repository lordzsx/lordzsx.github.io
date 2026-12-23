import { useState } from 'react';
import { Heart, CheckCircle2 } from 'lucide-react';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { startMultiSelect } from '../lib/multiSelect';
import { getDisplayStatus } from '../lib/smartStatus';
import { resolveWorkStatus } from '../lib/workStatus';
import { useLang } from '../lib/i18n';
import { detailPathFor, workIdFor } from '../lib/workId';

const LIBRARY_STATUS_KEYS = {
  'يشاهد حالياً': 'library.status.watching',
  'يقرأ حالياً': 'library.status.reading',
  'مكتمل': 'library.status.completed',
  'مشاهدة لاحقاً': 'library.status.planToWatch',
  'قراءة لاحقاً': 'library.status.planToRead',
  'معلّق': 'library.status.onHold',
  'متروك': 'library.status.dropped',
  'قريباً': 'library.status.comingSoon',
};

const PUBLICATION_TONES = {
  ONGOING: '#5eead4', FINISHED: '#d4d4d8', UPCOMING: '#7dd3fc',
  ON_HIATUS: '#fcd34d', CANCELLED: '#fda4af',
};

export default function SelectableItemCard({
  item, index = 0, isFav, onClick, onFavorite, onDelete,
  selectionMode, selected, onSelect, onLongPress,
  section = 'anime',
}) {
  const { t } = useLang();
  const [imgError, setImgError] = useState(false);
  const display = getDisplayStatus(item);
  const publication = resolveWorkStatus({
    type: section === 'manga' ? 'manga' : 'anime',
    item,
  });
  const statusColor = display.color || '#6b7280';
  const statusLabel = display.label
    ? t(LIBRARY_STATUS_KEYS[display.label] || display.label)
    : t('library.status.all');
  const publicationLabel = publication ? t(publication.labelKey) : '';
  const publicationTone = publication ? (PUBLICATION_TONES[publication.code] || '#d4d4d8') : '';
  const typeLabel = item.type || (section === 'manga' ? t('library.tab.manga') : t('library.tab.anime'));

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
      className={`group relative flex h-full cursor-pointer select-none flex-col overflow-hidden rounded-2xl border bg-card transition-all duration-300 hover:-translate-y-1 ${
        selected ? 'border-primary ring-2 ring-primary/45' : 'hover:border-[color:var(--status-color)]/60'
      } ${index < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={{
        '--status-color': statusColor,
        borderColor: selected ? 'rgb(var(--neon-rgb))' : `${statusColor}88`,
        boxShadow: `inset 0 0 0 1px ${statusColor}18, 0 12px 30px -24px ${statusColor}aa`,
        ...(index < 12 ? { animationDelay: `${Math.min(index * 0.03, 0.3)}s` } : {}),
      }}
    >
      {selectionMode && (
        <div className={`absolute inset-0 z-30 transition-all ${selected ? 'bg-primary/20' : 'bg-black/0'}`}>
          <div className={`absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all ${
            selected ? 'border-primary bg-primary' : 'border-white/50 bg-black/30'
          }`}>
            {selected && <CheckCircle2 size={14} className="text-black" fill="currentColor" />}
          </div>
        </div>
      )}

      <div className="relative aspect-[3/4] overflow-hidden bg-muted/20">
        {item.imageUrl && !imgError ? (
          <img
            decoding="async" src={item.imageUrl} alt={item.title} loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-deep-sea/20 to-charcoal">
            <span className="text-3xl font-bold text-muted-foreground/20">{item.title?.charAt(0)}</span>
          </div>
        )}

        {/* The status is one continuous part of the card, not a floating pill:
            a colour wash from the very top-left corner into the caption. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-24"
          style={{ background: `linear-gradient(180deg, ${statusColor}cc 0%, ${statusColor}55 38%, transparent 100%)` }} />
        <div className="absolute left-2 top-2 z-20 flex max-w-[80%] flex-col items-start gap-1">
          {publicationLabel ? (
            <span className="max-w-full truncate rounded-md px-1.5 py-0.5 text-[8.5px] font-black leading-none backdrop-blur-sm"
              style={{ color: publicationTone, background: 'rgba(0,0,0,.72)', border: `1px solid ${publicationTone}55` }}>
              {publicationLabel}
            </span>
          ) : null}
          <span className="max-w-full truncate rounded-md px-1.5 py-0.5 text-[8.5px] font-black leading-none text-white"
            style={{ background: statusColor, boxShadow: `0 5px 14px -8px ${statusColor}` }}>
            {statusLabel}
          </span>
        </div>

        {onFavorite && !selectionMode && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onFavorite(); }}
            aria-label={t('library.toast.favoriteAdded')}
            className="absolute right-2 top-2 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/55 backdrop-blur-sm transition-transform active:scale-90"
          >
            <Heart size={12} className={isFav ? 'fill-crimson text-crimson' : 'text-white/65'} />
          </button>
        )}

        {/* Info inside the artwork is limited to rating + type. */}
        <div className="absolute inset-x-2 bottom-2 z-20 flex items-end justify-between gap-1">
          {item.score ? (
            <span className="flex items-center gap-1 rounded-md border border-white/10 bg-black/78 px-1.5 py-0.5 text-[9.5px] font-black text-yellow-400 backdrop-blur-sm">
              ★ <span className="text-white">{Number(item.score) ? Number(item.score).toFixed(1) : item.score}</span>
            </span>
          ) : <span />}
          {typeLabel ? (
            <span className="max-w-[62%] truncate rounded-md border border-white/10 bg-black/78 px-1.5 py-0.5 text-[8.5px] font-black text-white/80 backdrop-blur-sm">
              {typeLabel}
            </span>
          ) : null}
        </div>
      </div>

      {/* Caption and status share the same tint, with no gap between them. */}
      <div className="relative flex min-h-[54px] flex-col justify-center border-t px-2.5 py-2"
        style={{
          borderColor: `${statusColor}55`,
          background: `linear-gradient(180deg, ${statusColor}20, #08080a 92%)`,
        }}>
        <h3 className="line-clamp-2 text-[11px] font-bold leading-tight text-white" dir="auto">{item.title}</h3>
      </div>
    </div>
  );
}
