import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const STORAGE_KEY = 'zord_scroll_positions';
const MAX_ROUTES = 30;

function readPositions() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePositions(positions) {
  try {
    const keys = Object.keys(positions);
    if (keys.length > MAX_ROUTES) {
      keys.slice(0, keys.length - MAX_ROUTES).forEach((key) => delete positions[key]);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
  } catch { /* storage unavailable */ }
}

/**
 * Restores the reader's place after a reload or a cold app launch. Positions
 * are saved per URL so switching tabs/pages still starts at the top, while
 * returning to a previously visited page lands exactly where it was left.
 */
export default function ScrollMemory() {
  const location = useLocation();
  const key = `${location.pathname}${location.search}`;
  const keyRef = useRef(key);
  // While a saved offset is being re-applied, scroll events at 0 must not
  // overwrite it with the top of a still-rendering page.
  const restoringRef = useRef(false);

  useEffect(() => {
    keyRef.current = key;
  }, [key]);

  useEffect(() => {
    let frame = 0;
    let userMoved = false;
    const markMoved = () => { userMoved = true; };
    const save = () => {
      frame = 0;
      if (restoringRef.current) return;
      const positions = readPositions();
      const y = Math.round(window.scrollY || 0);
      // While a reloaded page is still mounting, the browser reports 0 before
      // the saved offset is restored. Never let that transient top overwrite
      // a real saved position unless the reader actually moved the page.
      if (y === 0 && !userMoved && Number(positions[keyRef.current] || 0) > 8) return;
      positions[keyRef.current] = y;
      writePositions(positions);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(save);
    };
    const onHidden = () => { if (document.visibilityState === 'hidden') save(); };
    // Save the position before a click can navigate; the next route may
    // scroll to the top before this page unmounts.
    const pin = () => {
      if (restoringRef.current) return;
      const positions = readPositions();
      const y = Math.round(window.scrollY || 0);
      if (y === 0 && Number(positions[keyRef.current] || 0) > 8) return;
      positions[keyRef.current] = y;
      writePositions(positions);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', markMoved, { passive: true });
    window.addEventListener('touchmove', markMoved, { passive: true });
    window.addEventListener('keydown', markMoved);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onHidden);
    document.addEventListener('pointerdown', pin, true);
    document.addEventListener('click', pin, true);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', markMoved);
      window.removeEventListener('touchmove', markMoved);
      window.removeEventListener('keydown', markMoved);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onHidden);
      document.removeEventListener('pointerdown', pin, true);
      document.removeEventListener('click', pin, true);
    };
  }, []);

  useEffect(() => {
    // Restore a saved place for this exact URL on reloads, a return from
    // another site, and browser back/forward. Forward navigation to a page
    // with no saved position still starts at the top.
    let target = Number(readPositions()[key] || 0);
    if (!target || target < 8) {
      restoringRef.current = false;
      return undefined;
    }

    let cancelled = false;
    let timer = 0;
    let tries = 0;
    restoringRef.current = true;
    const finish = () => { restoringRef.current = false; };
    // A real gesture means the reader chose a new position; stop protecting
    // the old one and let the save watcher take over again.
    const onGesture = () => finish();
    const tick = () => {
      if (cancelled) return;
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.min(target, maxY);
      if (Math.abs((window.scrollY || 0) - y) > 2) {
        window.scrollTo({ top: y, left: 0, behavior: 'auto' });
      }
      tries += 1;
      if (tries < 80 && Math.abs((window.scrollY || 0) - target) > 2) {
        timer = window.setTimeout(tick, 80);
      } else {
        finish();
      }
    };
    window.addEventListener('wheel', onGesture, { passive: true });
    window.addEventListener('touchmove', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture);
    const onPageShow = () => {
      if ((window.scrollY || 0) >= 8) return;
      target = Number(readPositions()[key] || 0);
      if (target < 8) return;
      tries = 0;
      restoringRef.current = true;
      tick();
    };
    window.addEventListener('pageshow', onPageShow);
    timer = window.setTimeout(tick, 80);
    return () => {
      cancelled = true;
      finish();
      window.clearTimeout(timer);
      window.removeEventListener('wheel', onGesture);
      window.removeEventListener('touchmove', onGesture);
      window.removeEventListener('keydown', onGesture);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [key, location.state?.restoredRoute]);

  return null;
}
