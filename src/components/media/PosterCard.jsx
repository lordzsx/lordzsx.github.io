import { motion } from 'framer-motion';
import { Star, CheckCircle2 } from 'lucide-react';
import { useLongPress } from '@/hooks/useLongPress';
import { DUR, EASE, staggerChild } from '@/lib/motion';

/**
 * THE poster card. Home rows, Discover rows, Latest and Seasons all render
 * this one component, so a work looks identical everywhere:
 * 2:3 poster, 12px radius, score top-left, type/episode badge top-right,
 * title max 2 lines at 12px, meta at 11px, letter fallback for missing art.
 */
export default function PosterCard({
  image,
  title,
  meta,
  score,
  topRight,
  isNew = false,
  newLabel = 'NEW',
  selected = false,
  selectionMode = false,
  index = 0,
  onClick,
  onToggle,
  onLongPress,
  onPointerDown,
  onImageError,
  className = '',
}) {
  const lp = useLongPress(onLongPress || (() => {}));
  const enter = staggerChild(index);
  const label = title || '?';

  const handleClick = () => {
    if (selectionMode) onToggle?.();
    else onClick?.();
  };

  return (
    <motion.div
      initial={enter.initial}
      animate={enter.animate}
      transition={enter.transition}
      className={`group relative ${className}`}
    >
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        transition={{ duration: DUR.fast, ease: EASE }}
        onClick={lp.wrapClick(handleClick)}
        onPointerDown={(e) => { lp.onPointerDown(e); onPointerDown?.(e); }}
        onPointerUp={lp.onPointerUp}
        onPointerLeave={lp.onPointerLeave}
        onPointerCancel={lp.onPointerCancel}
        className={`block w-full text-right rounded-xl ${selected ? 'ring-2 ring-primary' : ''}`}
      >
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-[#121212] border border-border/40">
          {image ? (
            <img
              src={image}
              alt={label}
              loading="lazy"
              decoding="async"
              onError={onImageError}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <span className="text-2xl font-black text-muted-foreground/20">{label.charAt(0)}</span>
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/25 to-transparent" />

          {/* Score — always top-left */}
          {score ? (
            <div className={`absolute left-1.5 glass rounded-md px-1.5 py-0.5 flex items-center gap-1 ${selectionMode ? 'top-8' : 'top-1.5'}`}>
              <Star size={9} className="text-yellow-400" fill="currentColor" />
              <span className="text-[10px] font-bold text-white leading-none">{score}</span>
            </div>
          ) : null}

          {/* Type / episode badge — always top-right */}
          {topRight ? (
            <div className="absolute top-1.5 right-1.5 glass rounded-md px-1.5 py-0.5 flex items-center gap-1 text-[10px] leading-none">
              {topRight}
            </div>
          ) : null}

          {isNew && (
            <span
              className={`absolute right-1.5 text-[10px] font-black px-1.5 py-0.5 rounded leading-none ${topRight ? 'top-8' : 'top-1.5'}`}
              style={{ background: 'rgb(var(--neon-rgb))', color: '#000' }}
            >
              {newLabel}
            </span>
          )}

          {selectionMode && (
            <div className={`absolute top-1.5 left-1.5 w-5 h-5 rounded-full flex items-center justify-center border-2 ${selected ? 'border-primary bg-primary' : 'border-white/60 bg-black/40'}`}>
              {selected && <CheckCircle2 size={12} className="text-black" fill="currentColor" />}
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 p-2">
            <p className="text-[12px] font-bold text-white leading-snug line-clamp-2" dir="auto">{label}</p>
            {meta ? <p className="text-[11px] text-white/55 mt-0.5 truncate leading-none">{meta}</p> : null}
          </div>
        </div>
      </motion.button>
    </motion.div>
  );
}