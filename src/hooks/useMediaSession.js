import { useEffect, useRef } from 'react';
import { coverCandidates, positionOf, sessionText } from '../lib/mediaSession';

const STEP = 10;
// Two players can overlap for a moment (page player and mini screen): only the
// one that wrote last may clear what the phone shows.
let owner = null;

/** Show this video's cover, names and controls in the phone's notification and lock screen. */
export default function useMediaSession(videoRef, {
  enabled = true, work = '', episode = '', episodeTitle = '', single = false, covers = [], onPrev = null, onNext = null,
}) {
  const id = useRef({}).current;
  const go = useRef({});
  go.current = { onPrev, onNext };
  const reshow = useRef(null);
  const coverKey = covers.filter(Boolean).join('\n');
  const canPrev = !!onPrev;
  const canNext = !!onNext;

  useEffect(() => {
    if (!enabled || !('mediaSession' in navigator) || typeof window.MediaMetadata !== 'function') return undefined;
    const session = navigator.mediaSession;
    let alive = true;
    owner = id;
    const text = sessionText({ work, episode, episodeTitle, single });
    const show = (artwork) => {
      if (!alive) return;
      reshow.current = () => show(artwork);
      if (owner !== id) return;
      try { session.metadata = new window.MediaMetadata({ ...text, artwork }); } catch { /* keep the last one */ }
    };
    const list = coverCandidates(coverKey.split('\n'), window.location.href);
    // The browser downloads one cover and falls back to the site icon if that
    // fails, so only hand it a picture that has really loaded.
    const tryCover = (i) => {
      if (!alive || i >= list.length) return;
      const img = new Image();
      img.onload = () => show([{ src: list[i], sizes: `${img.naturalWidth}x${img.naturalHeight}` }]);
      img.onerror = () => tryCover(i + 1);
      img.src = list[i];
    };
    show(list.length ? [{ src: list[list.length - 1] }] : []);
    tryCover(0);
    return () => {
      alive = false;
      if (owner === id) { try { session.metadata = null; } catch { /* ignore */ } }
    };
  }, [enabled, work, episode, episodeTitle, single, coverKey, id]);

  useEffect(() => {
    if (!enabled || !('mediaSession' in navigator)) return undefined;
    const session = navigator.mediaSession;
    const set = (action, handler) => { try { session.setActionHandler(action, handler); } catch { /* not supported here */ } };
    const jump = (to) => {
      const el = videoRef.current;
      if (!el || !Number.isFinite(el.duration)) return;
      el.currentTime = Math.max(0, Math.min(el.duration - 0.1, to(el)));
    };
    const handlers = {
      play: () => { videoRef.current?.play?.().catch(() => {}); },
      pause: () => { videoRef.current?.pause?.(); },
      seekbackward: (d) => jump((el) => el.currentTime - (d?.seekOffset || STEP)),
      seekforward: (d) => jump((el) => el.currentTime + (d?.seekOffset || STEP)),
      seekto: (d) => { if (Number.isFinite(d?.seekTime)) jump(() => d.seekTime); },
      previoustrack: canPrev ? () => go.current.onPrev?.() : null,
      nexttrack: canNext ? () => go.current.onNext?.() : null,
    };
    const apply = () => { for (const [action, handler] of Object.entries(handlers)) set(action, handler); };
    const sync = (event) => {
      const el = videoRef.current;
      if (!el || event.target !== el) return;
      if (event.type === 'play' && owner !== id) { owner = id; apply(); reshow.current?.(); }
      if (owner !== id) return;
      try {
        session.playbackState = el.paused ? 'paused' : 'playing';
        const at = positionOf(el);
        if (at) session.setPositionState?.(at);
      } catch { /* ignore */ }
    };
    owner = id;
    apply();
    // Media events don't bubble, but they can be caught on the way down. That
    // keeps working when the player swaps its <video> for a new server.
    const events = ['play', 'pause', 'seeked', 'ratechange', 'durationchange', 'ended'];
    events.forEach((name) => document.addEventListener(name, sync, true));
    return () => {
      events.forEach((name) => document.removeEventListener(name, sync, true));
      if (owner !== id) return;
      for (const action of Object.keys(handlers)) set(action, null);
      try { session.playbackState = 'none'; } catch { /* ignore */ }
    };
  }, [enabled, canPrev, canNext, videoRef, id]);
}
