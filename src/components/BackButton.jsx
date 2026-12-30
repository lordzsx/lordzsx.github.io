import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useLang } from '../lib/i18n';

const HOME_PATHS = ['/', '/index.html'];

/**
 * BackButton — the small white back arrow shown on every non-home page.
 *
 * It is rendered once by Layout (never per page) so every screen gets the same
 * control: the pages that already draw their own header arrow opt out through
 * pageLayouts.js (`showBackButton: false`) to avoid two of them on screen.
 *
 * Behaviour: go back in history when there is somewhere to go back to,
 * otherwise land on the home screen instead of leaving the app.
 */
export default function BackButton() {
  const { t } = useLang();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const goBack = useCallback(() => {
    let canGoBack = false;
    try {
      // React Router keeps its own index; history.length alone is unreliable
      // when the app was opened directly on a deep link.
      canGoBack = (window.history.state?.idx ?? 0) > 0;
    } catch {
      canGoBack = false;
    }
    if (canGoBack) navigate(-1);
    else navigate('/', { replace: true });
  }, [navigate]);

  // The arrow floats over the page, so it steps aside while the reader moves
  // down through the cards and comes back with the first move up.
  const [away, setAway] = useState(false);
  useEffect(() => {
    setAway(false);
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setAway(y > last && y > 60);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  if (HOME_PATHS.includes(pathname)) return null;

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label={t('backButton.back')}
      title={t('backButton.back')}
      className={`fixed z-[75] grid place-items-center w-14 h-14 rounded-full text-white
                 touch-manipulation group/back transition-opacity duration-200 focus-visible:opacity-100
                 ${away ? 'pointer-events-none opacity-0' : ''}`}
      style={{
        // The visual circle stays 36px, but the button is a 56px invisible
        // target: a mouse click 10px away from the arrow still lands on it.
        left: 'calc(0px + env(safe-area-inset-left, 0px))',
        bottom: 'calc(74px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <span className="grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-black/70 backdrop-blur-md
                       shadow-[0_8px_22px_rgba(0,0,0,0.55)] transition-transform
                       group-hover/back:border-primary/60 group-hover/back:text-primary
                       group-active/back:scale-90">
        <ChevronRight size={18} strokeWidth={2.6} />
      </span>
    </button>
  );
}
