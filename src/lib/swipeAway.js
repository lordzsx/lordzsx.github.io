/** Handlers that dismiss a notice when it is swiped left or right. */
export function swipeAway(onAway) {
  let from = null;
  const rest = (el) => { from = null; el.style.translate = ''; el.style.opacity = ''; };
  return {
    style: { touchAction: 'pan-y' },
    onPointerDown: (e) => { from = e.clientX; },
    onPointerMove: (e) => {
      if (from === null) return;
      const by = e.clientX - from;
      if (Math.abs(by) > 8) { e.currentTarget.style.translate = `${by}px 0`; e.currentTarget.style.opacity = String(Math.max(0.3, 1 - Math.abs(by) / 250)); }
    },
    onPointerUp: (e) => { const far = from !== null && Math.abs(e.clientX - from) > 60; rest(e.currentTarget); if (far) onAway(); },
    onPointerCancel: (e) => rest(e.currentTarget),
    onPointerLeave: (e) => rest(e.currentTarget),
  };
}
