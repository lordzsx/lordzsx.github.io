// Battery & thermal guard. Eco mode switches on by itself when the battery is
// below 20% and not charging, or when frame times show the device is throttling,
// and switches off again once things are back to normal. It adds the class
// "eco" to <html> (CSS drops blur/glow/animations) and isEco() lets heavy
// background work (prefetching, image processing) stand down.
let eco = false, battery = null, lowBattery = false, hot = false;
const listeners = new Set();

export const isEco = () => eco;
export const onEcoChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function apply() {
  const next = lowBattery || hot;
  if (next === eco) return;
  eco = next;
  document.documentElement.classList.toggle('eco', eco);
  listeners.forEach((fn) => { try { fn(eco); } catch { /* listener failed */ } });
}

export function initEcoMode() {
  if (typeof window === 'undefined' || window.__zordEco) return;
  window.__zordEco = true;

  // Battery
  if (navigator.getBattery) {
    navigator.getBattery().then((b) => {
      battery = b;
      const upd = () => { lowBattery = b.level < 0.2 && !b.charging; apply(); };
      ['levelchange', 'chargingchange'].forEach((e) => b.addEventListener(e, upd));
      upd();
    }).catch(() => {});
  }

  // Frame-time monitor: sustained slow frames (median > ~33ms) = thermal pressure / weak device.
  const cores = navigator.hardwareConcurrency || 4;
  const slowLimit = cores <= 4 ? 40 : 34;
  let last = 0, window_ = [], slowStreak = 0, goodStreak = 0, raf = 0;
  const loop = (t) => {
    if (document.visibilityState !== 'visible') { last = 0; raf = requestAnimationFrame(loop); return; }
    if (last) {
      const dt = t - last;
      if (dt < 500) window_.push(dt);        // ignore tab-switch gaps
      if (window_.length >= 90) {            // ~1.5-3 s window
        const s = [...window_].sort((a, b) => a - b), med = s[s.length >> 1];
        window_ = [];
        if (med > slowLimit) { slowStreak++; goodStreak = 0; } else { goodStreak++; slowStreak = 0; }
        if (slowStreak >= 3 && !hot) { hot = true; apply(); }
        if (goodStreak >= 6 && hot) { hot = false; apply(); }
      }
    }
    last = t;
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  window.__zordEcoStop = () => cancelAnimationFrame(raf);
  void battery;
}
