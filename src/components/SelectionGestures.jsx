import { useEffect } from 'react';
import {
  cardsAround, groupOfCard, isSelecting, selectAll, selectedEntries, setSelection, startSelection, stopSelection,
} from '@/lib/multiSelect';
import { groupState, paintRange } from '@/lib/selectionCore';

const HOLD_EVENT = 'zord-card-held';
const EDGE = 96;          // px from the screen edge where the page starts to scroll
const MAX_SPEED = 16;     // px per frame at the very edge

const selectionMap = () => new Map(selectedEntries().map((entry) => [entry.key, entry]));
const cardAt = (x, y) => {
  for (const el of document.elementsFromPoint(x, y)) {
    const card = el.closest?.('[data-ms-card]');
    if (card) return card;
  }
  return null;
};
const scrollerOf = (el) => {
  for (let node = el?.parentElement; node && node !== document.body; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
};
// A sideways drag inside a rail belongs to the rail: it scrolls.
const inRail = (el) => {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(node).overflowX)) return true;
  }
  return false;
};

/** Drag-to-select for finger and mouse, plus Ctrl+A and Esc. Mounted once. */
export default function SelectionGestures() {
  useEffect(() => {
    let paint = null;   // { list, groups, from, before, on, x, y, scroller, frame }
    let press = null;   // { card, x, y, held, rail, mouse }

    const update = () => {
      let to = -1;
      const card = cardAt(paint.x, paint.y);
      if (card) {
        to = paint.list.indexOf(card);
        if (to < 0) { // more cards were loaded while dragging
          const start = paint.list[paint.from];
          paint.list = cardsAround(start);
          paint.groups = paint.list.map(groupOfCard);
          paint.from = Math.max(0, paint.list.indexOf(start));
          to = paint.list.indexOf(card);
        }
      }
      if (to < 0 || to === paint.to) return;
      paint.to = to;
      setSelection(paintRange(paint.before, paint.groups, paint.from, to, paint.on));
    };

    const autoScroll = () => {
      if (!paint) return;
      const bottom = window.innerHeight - EDGE * 1.6; // the action bar sits there
      const pull = paint.y < EDGE ? (paint.y - EDGE) / EDGE : paint.y > bottom ? (paint.y - bottom) / EDGE : 0;
      if (pull) {
        const by = Math.max(-1, Math.min(1, pull)) * MAX_SPEED;
        if (paint.scroller) paint.scroller.scrollTop += by;
        else window.scrollBy(0, by);
        update();
      }
      paint.frame = requestAnimationFrame(autoScroll);
    };

    const beginPaint = (card, x, y, held = false) => {
      const list = cardsAround(card);
      const from = list.indexOf(card);
      if (from < 0) return;
      const group = groupOfCard(card);
      // Holding a card already selected it, so dragging on from there adds.
      const on = held || !isSelecting() || groupState(selectionMap(), group) !== 'all';
      if (!isSelecting()) startSelection(group);
      paint = {
        list, groups: list.map(groupOfCard), from, to: -1, before: selectionMap(), on, x, y, scroller: scrollerOf(card), frame: 0,
      };
      document.documentElement.classList.add('zord-painting');
      update();
      paint.frame = requestAnimationFrame(autoScroll);
    };
    const endPaint = () => {
      if (!paint) return;
      cancelAnimationFrame(paint.frame);
      paint = null;
      document.documentElement.classList.remove('zord-painting');
    };

    // ── finger ────────────────────────────────────────────────────────────
    const onTouchStart = (event) => {
      if (event.touches.length !== 1) { press = null; endPaint(); return; }
      const card = event.target.closest?.('[data-ms-card]');
      const touch = event.touches[0];
      press = card ? { card, x: touch.clientX, y: touch.clientY, held: false, rail: inRail(card) } : null;
    };
    const onHeld = () => { if (press) press.held = true; };
    const onTouchMove = (event) => {
      if (!press && !paint) return;
      const touch = event.touches[0];
      if (paint) {
        event.preventDefault();
        paint.x = touch.clientX; paint.y = touch.clientY;
        update();
        return;
      }
      const dx = Math.abs(touch.clientX - press.x);
      const dy = Math.abs(touch.clientY - press.y);
      if (press.held) event.preventDefault(); // held: the page must not scroll away
      if (Math.max(dx, dy) < (press.held ? 18 : 9)) return;
      const sideways = isSelecting() && !press.rail && dx > dy * 1.2;
      if (press.held || sideways) {
        event.preventDefault();
        beginPaint(press.card, touch.clientX, touch.clientY, press.held);
      } else press = null; // an ordinary scroll
    };
    const onTouchEnd = (event) => {
      press = null;
      if (!paint) return;
      event.stopPropagation(); // the page must not read the drag as its own swipe
      endPaint();
    };

    // ── mouse ─────────────────────────────────────────────────────────────
    let swallowClick = false;
    const onPointerDown = (event) => {
      swallowClick = false;
      if (event.pointerType !== 'mouse' || event.button !== 0 || !isSelecting()) return;
      const card = event.target.closest?.('[data-ms-card]');
      if (card && !inRail(card)) press = { card, x: event.clientX, y: event.clientY, mouse: true };
    };
    const onPointerMove = (event) => {
      if (event.pointerType !== 'mouse') return;
      if (paint) { paint.x = event.clientX; paint.y = event.clientY; update(); return; }
      if (press?.mouse && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) {
        beginPaint(press.card, event.clientX, event.clientY);
      }
    };
    const onPointerUp = (event) => {
      if (event.pointerType !== 'mouse') return;
      press = null;
      if (paint) { swallowClick = true; endPaint(); }
    };
    const onClick = (event) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault(); event.stopPropagation();
    };

    // ── keyboard ──────────────────────────────────────────────────────────
    const onKeyDown = (event) => {
      if (!isSelecting() || event.defaultPrevented) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === 'Escape') { event.preventDefault(); stopSelection(); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') { event.preventDefault(); selectAll(); }
    };

    const active = { passive: false, capture: true };
    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    document.addEventListener('touchmove', onTouchMove, active);
    document.addEventListener('touchend', onTouchEnd, true);
    document.addEventListener('touchcancel', onTouchEnd, true);
    window.addEventListener(HOLD_EVENT, onHeld);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      endPaint();
      document.removeEventListener('touchstart', onTouchStart, true);
      document.removeEventListener('touchmove', onTouchMove, true);
      document.removeEventListener('touchend', onTouchEnd, true);
      document.removeEventListener('touchcancel', onTouchEnd, true);
      window.removeEventListener(HOLD_EVENT, onHeld);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
  return null;
}
