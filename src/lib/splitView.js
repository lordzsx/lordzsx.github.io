/** Sizes of the split view: the whole picture on one side, the open panel on the other. */
export const BESIDE_W = 900;
export const BESIDE_H = 380;

/** Whether a player inside a page has room for the panel without growing to the whole screen. */
export const hasRoom = (box) => box.w >= BESIDE_W && box.h >= BESIDE_H;

/**
 * Where the split happens while a panel is open.
 * 'beside': inside the player's own place on the page. 'expanded': the player
 * takes the whole screen until the panel closes. 'full': it already had it.
 */
export function splitMode(prev, { open, inline, box }) {
  if (!open) return '';
  if (!inline) return 'full';
  if (prev === 'expanded') return prev; // its box is the screen now, so its size says nothing about the page
  return hasRoom(box) ? 'beside' : 'expanded';
}

/** Side by side on a wide box, one above the other on a tall one. `h` is the height left above the keyboard. */
export function splitLayout({ w, h }, visible = h) {
  const row = w >= 560 && w > h;
  if (row) return { row, dock: Math.round(Math.min(w * 0.5, Math.max(300, Math.min(390, w * 0.38)))), picture: 0 };
  return { row, dock: 0, picture: Math.round(Math.min((w * 9) / 16, visible * 0.5)) };
}
