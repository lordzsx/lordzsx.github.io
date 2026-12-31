import { useEffect } from 'react';

const CARD = '.vol-card, .sched-card, .slip, .work-row';

/**
 * Mouse/trackpad polish that the touch UI never needed:
 * - The wheel always moves the page; Shift + wheel moves a horizontal rail,
 *   which browsers do by themselves.
 * - Click-drag on a horizontal rail scrolls it (with click suppression).
 * - The arrow keys move between the works of a list once one has the focus.
 * Touch scrolling and the existing arrow buttons keep working as before.
 */
export default function DesktopInputEnhancements() {
  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return undefined;

    const findRail = (target) => target?.closest?.('.overflow-x-auto:not([data-no-drag]):not([data-hscroll]), [data-hscroll]:not([data-hscroll="1"])');
    const canScroll = (rail) => rail && rail.scrollWidth > rail.clientWidth + 2;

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

    // The nearest work in the direction of the arrow, by where it stands on the screen.
    const onArrow = (event) => {
      if (!/^Arrow/.test(event.key) || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.defaultPrevented) return;
      const from = document.activeElement?.closest?.(CARD);
      const list = from?.closest('.grid, [data-hscroll]');
      if (!list) return;
      const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      const here = from.getBoundingClientRect();
      let best = null;
      let distance = Infinity;
      for (const card of (dy ? document : list).querySelectorAll(CARD)) {
        if (card === from) continue;
        const box = card.getBoundingClientRect();
        if (!box.width) continue;
        const x = (box.left + box.width / 2) - (here.left + here.width / 2);
        const y = (box.top + box.height / 2) - (here.top + here.height / 2);
        const ahead = x * dx + y * dy;
        const aside = Math.abs(dx ? y : x);
        if (ahead < 12 || (dx && aside > here.height / 2)) continue;
        if (ahead + aside * 2 < distance) { distance = ahead + aside * 2; best = card; }
      }
      if (!best) return;
      event.preventDefault();
      const target = best.matches('button, a, [tabindex]') ? best : best.querySelector('button, a, [tabindex]');
      target?.focus({ preventScroll: true });
      best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    };

    document.addEventListener('keydown', onArrow);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, { passive: false });
    document.addEventListener('pointerup', endDrag, true);
    document.addEventListener('pointercancel', endDrag, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('keydown', onArrow);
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
