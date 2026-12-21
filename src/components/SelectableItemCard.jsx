import { useState } from 'react';
import { Heart, CheckCircle2 } from 'lucide-react';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { startMultiSelect } from '../lib/multiSelect';
import { getDisplayStatus } from '../lib/smartStatus';
import { useLang } from '../lib/i18n';
import { detailPathFor, workIdFor } from '../lib/workId';

export default function SelectableItemCard({
  item, index = 0, isFav, onClick, onFavorite, onDelete,
  selectionMode, selected, onSelect, onLongPress,
  section = 'anime',
}) {
  const { t } = useLang();
  const [imgError, setImgError] = useState(false);
  const display = getDisplayStatus(item);

  const scoreColor = item.score >= 9 ? 'text-neon' :
    item.score >= 7 ? 'text-yellow-400' :
    item.score >= 5 ? 'text-orange-400' : 'text-crimson';

  // Long-press → page-provided handler (multi-select) or unified quick actions; short tap → open / select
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
      className={`group relative flex flex-col h-full rounded-xl overflow-hidden bg-card border transition-all duration-300 cursor-pointer select-none hover:-translate-y-1 ${
        selected ? 'border-primary' : 'border-border/50 hover:border-neon/20'
      } ${index < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={{
        ...(index < 12 ? { animationDelay: `${Math.min(index * 0.03, 0.3)}s` } : {}),
        ...(selected ? { boxShadow: '0 0 10px rgb(var(--neon-rgb))' } : {}),
      }}
    >
      {/* Selection overlay */}
      {selectionMode && (
        <div className={`absolute inset-0 z-10 transition-all ${selected ? 'bg-primary/20' : 'bg-black/0'}`}>
          <div className={`absolute top-2 left-2 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all ${
            selected ? 'border-primary bg-primary' : 'border-white/50 bg-black/30'
          }`}>
            {selected && <CheckCircle2 size={14} className="text-black" fill="currentColor" />}
          </div>
        </div>
      )}

      {/* Image */}
      <div className="aspect-[3/4] relative overflow-hidden bg-muted/20">
        {item.imageUrl && !imgError ? (
          <img decoding="async"
            src={item.imageUrl}
            alt={item.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            onError={() => setImgError(true)}
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-deep-sea/20 to-charcoal">
            <span className="text-3xl font-bold text-muted-foreground/20">{item.title?.charAt(0)}</span>
          </div>
        )}

        {item.score && (
          <div className="absolute top-2 left-2 bg-black/75 border border-white/10 rounded-lg px-2 py-1 flex items-center gap-1">
            <span className={`text-xs font-bold ${scoreColor}`}>★{item.score}</span>
          </div>
        )}

        {display.label && !selectionMode && (
          <div className="absolute top-2 right-2 rounded-md px-1.5 py-0.5" style={{ background: display.color }}>
            <span className="text-[9px] font-black text-white">{display.label === 'قادم قريباً' ? t('selectableItemCard.upcoming') : '•'}</span>
          </div>
        )}

        {onFavorite && !selectionMode && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onFavorite(); }}
            className="absolute bottom-2 left-2 w-7 h-7 bg-black/75 border border-white/10 rounded-full flex items-center justify-center z-20 active:scale-90 transition-transform"
          >
            <Heart size={13} className={isFav ? 'text-crimson fill-crimson' : 'text-white/70'} />
          </button>
        )}
      </div>

      {/* Title */}
      {/* Fixed-height caption — every card in a row ends on the same line */}
      <div className="bg-black px-2 py-1.5 h-[50px] flex flex-col overflow-hidden">
        <h3 className="text-[11px] font-bold text-white line-clamp-2 leading-tight" dir="auto">{item.title}</h3>
        {display.label && (
          <span className="mt-auto inline-block self-start max-w-full truncate text-[8.5px] px-1.5 py-0.5 rounded-full font-bold text-white" style={{ background: display.color }}>
            {display.label}
          </span>
        )}
      </div>
    </div>
  );
}