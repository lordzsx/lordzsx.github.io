/* Small helps for every <video> on the page, whichever player drew it. */
if (typeof document !== 'undefined') {
  const playing = new Set();
  const pausedAt = new WeakMap();
  let lock = null;

  // The screen stays on while something is playing.
  const awake = async () => {
    const want = [...playing].some((v) => v.isConnected && !v.paused) && document.visibilityState === 'visible';
    try {
      if (want && !lock) { lock = await navigator.wakeLock?.request('screen') || null; lock?.addEventListener('release', () => { lock = null; }); }
      else if (!want && lock) { const held = lock; lock = null; await held.release(); }
    } catch { lock = null; /* refused, for example on low battery */ }
  };
  const real = (e) => e.target instanceof HTMLVideoElement && !e.target.muted && e.target.duration > 300;

  document.addEventListener('play', (e) => {
    if (!real(e)) return;
    const video = e.target; playing.add(video); awake();
    // Back after a long break: repeat a few seconds so the scene makes sense again.
    const left = pausedAt.get(video);
    if (left && Date.now() - left.when > 5 * 60000 && Math.abs(video.currentTime - left.time) < 1) video.currentTime = Math.max(0, video.currentTime - 5);
    pausedAt.delete(video);
  }, true);
  document.addEventListener('pause', (e) => {
    if (!(e.target instanceof HTMLVideoElement)) return;
    playing.delete(e.target); pausedAt.set(e.target, { when: Date.now(), time: e.target.currentTime }); awake();
  }, true);
  document.addEventListener('visibilitychange', awake);

  // Full screen: spread two fingers to fill the screen, pinch to show the whole picture again.
  let start = 0;
  const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const videoNow = () => { const f = document.fullscreenElement; return f ? (f.matches('video') ? f : f.querySelector('video')) : null; };
  document.addEventListener('touchstart', (e) => { start = e.touches.length === 2 && videoNow() ? gap(e.touches) : 0; }, { capture: true, passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!start || e.touches.length !== 2) return;
    const change = gap(e.touches) - start;
    if (Math.abs(change) < 60) return;
    const video = videoNow(); if (video) video.style.objectFit = change > 0 ? 'cover' : 'contain';
    start = 0;
  }, { capture: true, passive: true });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.querySelectorAll('video').forEach((v) => { v.style.objectFit = ''; }); });
}
