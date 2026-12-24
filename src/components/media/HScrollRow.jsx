import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/** Fixed width of one poster inside a horizontal row (identical everywhere). */
export const ROW_ITEM = 'w-[116px] sm:w-[132px] lg:w-[146px] xl:w-[158px] 2xl:w-[172px] shrink-0';

/**
 * Horizontal row of posters. Mouse users cannot drag a scroll container, so
 * on desktop two arrows step through it; touch scrolls as usual.
 */
export default function HScrollRow({ children, className = '' }) {
  const ref = useRef(null);
  const zoneRef = useRef(null);
  const { t } = useLang();

  // A mouse wheel is vertical, but these rows are horizontal. The listener is
  // on the whole row zone (not just the 1px scroll box), so the pointer only
  // has to be near the row. Scrolling is eased with rAF instead of jumping by
  // raw wheel deltas, and lets the page scroll again at either edge.
  useEffect(() => {
    const el = ref.current;
    const zone = zoneRef.current;
    if (!el || !zone) return undefined;
    let target = null;
    let raf = 0;
    const max = () => Math.max(0, el.scrollWidth - el.clientWidth);
    const tick = () => {
      if (target == null) return;
      const current = el.scrollLeft;
      const diff = target - current;
      if (Math.abs(diff) < 0.5) { el.scrollLeft = target; target = null; return; }
      el.scrollLeft = current + diff * 0.22;
      raf = requestAnimationFrame(tick);
    };
    const onWheel = (event) => {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const limit = max();
      if (limit <= 2) return;
      const pos = Math.abs(el.scrollLeft);
      const atStart = pos <= 2;
      const atEnd = pos >= limit - 2;
      const next = event.deltaY > 0;
      if ((next && atEnd) || (!next && atStart)) return;
      event.preventDefault();
      const sign = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
      const base = target == null ? el.scrollLeft : target;
      target = Math.max(0, Math.min(limit, base + event.deltaY * 1.55 * sign));
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    zone.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      zone.removeEventListener('wheel', onWheel);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Mouse users cannot drag a scroll container. Dragging the row works too,
  // and a drag never triggers the card click underneath.
  const drag = useRef(null);
  const suppressClick = useRef(false);
  const onPointerDown = (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const el = ref.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;
    drag.current = { x: event.clientX, left: el.scrollLeft, moved: false };
    suppressClick.current = false;
  };
  const onPointerMove = (event) => {
    const el = ref.current;
    const d = drag.current;
    if (!el || !d) return;
    const dx = event.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 5) return;
    d.moved = true;
    suppressClick.current = true;
    el.scrollLeft = d.left - dx;
  };
  const endDrag = () => { drag.current = null; setTimeout(() => { suppressClick.current = false; }, 0); };
  const onClickCapture = (event) => {
    if (!suppressClick.current) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const scroll = (dir) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.round(el.clientWidth * 0.8), behavior: 'smooth' });
  };

  return (
    <div
      ref={zoneRef}
      data-no-swipe
      className={`group/row relative -my-1 py-1 ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={onClickCapture}
    >
      <div
        ref={ref}
        data-hscroll="1"
        className="-mt-1.5 flex gap-3 overflow-x-auto pb-1 pt-1.5"
        style={{ scrollbarWidth: 'none', touchAction: 'pan-x pan-y', overscrollBehaviorX: 'contain' }}
      >
        {children}
      </div>

      <button
        type="button"
        aria-label={t("list.next")}
        onClick={() => scroll(-1)}
        className="zord-mouse-only absolute left-0 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-black/80 text-white/80 opacity-0 pointer-events-none transition-opacity hover:text-white group-hover/row:pointer-events-auto group-hover/row:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 lg:flex"
      >
        <ChevronLeft size={16} />
      </button>
      <button
        type="button"
        aria-label={t("list.previous")}
        onClick={() => scroll(1)}
        className="zord-mouse-only absolute right-0 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-black/80 text-white/80 opacity-0 pointer-events-none transition-opacity hover:text-white group-hover/row:pointer-events-auto group-hover/row:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 lg:flex"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}