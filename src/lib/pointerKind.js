/**
 * Which device made the last press. Android fires `contextmenu` on a long
 * touch, so the event alone cannot tell a right click from a held finger.
 */
let last = '';

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (event) => { last = event.pointerType || ''; }, { capture: true, passive: true });
}

/** True only for a real mouse (or trackpad) right click; false for finger and pen. */
export function isMouseEvent(event) {
  const type = event?.nativeEvent?.pointerType || event?.pointerType || last;
  return type === 'mouse';
}
