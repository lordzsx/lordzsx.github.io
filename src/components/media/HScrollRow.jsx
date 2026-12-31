import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/** Fixed width of one poster inside a horizontal row (identical everywhere). */
export const ROW_ITEM = 'w-[116px] sm:w-[132px] lg:w-[146px] xl:w-[158px] 2xl:w-[172px] shrink-0';

/**
 * Horizontal row of posters. On computers two arrows step through it, and it
 * can be dragged; the wheel always moves the page (Shift + wheel moves the row,
 * as browsers do by themselves). Touch scrolls as usual.
 */
export default function HScrollRow({ children, className = '' }) {
  const ref = useRef(null);
  const zoneRef = useRef(null);
  const { t } = useLang();

  // Which end the row stands at, so an arrow that leads nowhere is not shown.
  useEffect(() => {
    const el = ref.current;
    const zone = zoneRef.current;
    if (!el || !zone) return undefined;
    const read = () => {
      const room = el.scrollWidth - el.clientWidth;
      const at = Math.abs(el.scrollLeft);
      const rtl = getComputedStyle(el).direction === 'rtl';
      const start = at > 4;
      const end = at < room - 4;
      zone.toggleAttribute('data-more-left', rtl ? end : start);
      zone.toggleAttribute('data-more-right', rtl ? start : end);
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    zone.addEventListener('pointerenter', read);
    return () => { el.removeEventListener('scroll', read); zone.removeEventListener('pointerenter', read); };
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
        className="row-arrow is-left zord-mouse-only"
      >
        <ChevronLeft size={24} />
      </button>
      <button
        type="button"
        aria-label={t("list.previous")}
        onClick={() => scroll(1)}
        className="row-arrow is-right zord-mouse-only"
      >
        <ChevronRight size={24} />
      </button>
    </div>
  );
}