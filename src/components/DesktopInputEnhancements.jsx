import { useEffect } from 'react';

/**
 * Mouse/trackpad polish that the touch UI never needed:
 * - Shift + wheel scrolls a horizontal rail instead of the page.
 * - Click-drag on a horizontal rail scrolls it (with click suppression).
 * Touch scrolling and the existing arrow buttons keep working as before.
 */
export default function DesktopInputEnhancements() {
  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return undefined;

    const findRail = (target) => target?.closest?.('.overflow-x-auto:not([data-no-drag]), [data-hscroll]');
    const canScroll = (rail) => rail && rail.scrollWidth > rail.clientWidth + 2;

    const onWheel = (event) => {
      if (!event.shiftKey) return;
      const rail = findRail(event.target);
      if (!canScroll(rail)) return;
      event.preventDefault();
      rail.scrollLeft += event.deltaY || event.deltaX;
    };

    let drag = null;
    let suppressClick = false;

    const onPointerDown = (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      if (event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const rail = findRail(event.target);
      if (!canScroll(rail)) return;
      drag = { rail, startX: event.clientX, startY: event.clientY, startLeft: rail.scrollLeft, moved: false };
    };

    const onPointerMove = (event) => {
      if (!drag) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        drag.moved = true;
        drag.rail.classList.add('zord-drag-scroll');
        document.body.style.userSelect = 'none';
      }
      if (!drag.moved) return;
      event.preventDefault();
      drag.rail.scrollLeft = drag.startLeft - dx;
    };

    const endDrag = () => {
      if (!drag) return;
      if (drag.moved) {
        suppressClick = true;
        window.setTimeout(() => { suppressClick = false; }, 80);
        drag.rail.classList.remove('zord-drag-scroll');
        document.body.style.userSelect = '';
      }
      drag = null;
    };

    const onClick = (event) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, { passive: false });
    document.addEventListener('pointerup', endDrag, true);
    document.addEventListener('pointercancel', endDrag, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', endDrag, true);
      document.removeEventListener('pointercancel', endDrag, true);
      document.removeEventListener('click', onClick, true);
      document.body.style.userSelect = '';
    };
  }, []);

  return null;
}
