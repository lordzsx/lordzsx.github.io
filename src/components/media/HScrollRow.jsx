import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/** Fixed width of one poster inside a horizontal row (identical everywhere). */
export const ROW_ITEM = 'w-[112px] sm:w-[124px] xl:w-[136px] shrink-0';

/**
 * Horizontal row of posters. Mouse users cannot drag a scroll container, so
 * on desktop two arrows step through it; touch scrolls as usual.
 */
export default function HScrollRow({ children, className = '' }) {
  const ref = useRef(null);
  const { t } = useLang();

  const scroll = (dir) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.round(el.clientWidth * 0.8), behavior: 'smooth' });
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={ref}
        className="flex gap-3 overflow-x-auto pb-1"
        style={{ scrollbarWidth: 'none' }}
      >
        {children}
      </div>

      <button
        type="button"
        aria-label={t("list.next")}
        onClick={() => scroll(-1)}
        className="hidden lg:flex absolute left-0 top-1/2 -translate-y-1/2 z-10 w-8 h-8 items-center justify-center rounded-full bg-black/80 border border-white/10 text-white/80 hover:text-white"
      >
        <ChevronLeft size={16} />
      </button>
      <button
        type="button"
        aria-label={t("list.previous")}
        onClick={() => scroll(1)}
        className="hidden lg:flex absolute right-0 top-1/2 -translate-y-1/2 z-10 w-8 h-8 items-center justify-center rounded-full bg-black/80 border border-white/10 text-white/80 hover:text-white"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}