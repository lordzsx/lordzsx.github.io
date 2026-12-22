import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ShortcutsHub from './player/ShortcutsHub';

/**
 * App-wide desktop affordances: navigation chords plus the shared controls
 * hub. Pressing ? anywhere (outside an input) opens the same visual hub that
 * Settings links to, so the player shortcuts are discoverable everywhere.
 */
export default function DesktopShortcuts() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const chord = useRef({ key: '', at: 0 });

  useEffect(() => {
    const openHub = () => setOpen(true);
    window.addEventListener('zord-open-shortcuts', openHub);
    const onKey = (e) => {
      const el = e.target;
      if (el?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('zord-open-search'));
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { setOpen(false); return; }
      if (e.key === '?') { e.preventDefault(); setOpen(v => !v); return; }
      if (e.key === '/') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('zord-open-search'));
        return;
      }
      const key = e.key.toLowerCase();
      const now = Date.now();
      if (chord.current.key === 'g' && now - chord.current.at < 1200) {
        const map = { h: '/', d: '/discover', l: '/library', f: '/favorites', n: '/news', s: '/schedule', t: '/latest', c: '/chrono' };
        if (map[key]) { e.preventDefault(); navigate(map[key]); chord.current = { key: '', at: 0 }; return; }
      }
      chord.current = key === 'g' ? { key: 'g', at: now } : { key: '', at: 0 };
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('zord-open-shortcuts', openHub);
      window.removeEventListener('keydown', onKey);
    };
  }, [navigate]);

  return <ShortcutsHub open={open} onClose={() => setOpen(false)} />;
}
