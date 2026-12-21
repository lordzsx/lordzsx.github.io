import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search, PlayCircle } from 'lucide-react';
import SystemDrawer from './SystemDrawer';
import NotificationsBell from './NotificationsBell';
import BrandLogo from './BrandLogo';
// The AI panel (and its Markdown renderer) loads only the first time it is opened.
const NovaPanel = lazy(() => import('./NovaPanel'));
import { useToast } from '@/components/ui/use-toast';
import { isWhitelisted, isAdultUnlocked, toggleAdultUnlocked } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { useAuth } from '@/lib/AuthContext';
import { getContinue } from '@/lib/continueStore';
import { detailPathFor } from '@/lib/workId';

export function isNewKSA(dateStr) {
  if (!dateStr) return false;
  const ksaOffset = 3 * 60 * 60 * 1000;
  const nowKSA = Date.now() + ksaOffset;
  return (nowKSA - new Date(dateStr).getTime()) < 24 * 60 * 60 * 1000;
}

export default function ZordHeader() {
  const { t, dir } = useLang();
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [novaOpen, setNovaOpen] = useState(false);
  const [novaLoaded, setNovaLoaded] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resume] = useState(() => getContinue()[0] || null);
  useEffect(() => { if (novaOpen) setNovaLoaded(true); }, [novaOpen]);
  const { toast } = useToast();
  const adultPress = useRef(null);
  const adultFired = useRef(false);

  const openSearch = () => {
    if (location.pathname === '/discover') {
      window.dispatchEvent(new Event('zord-focus-search'));
      return;
    }
    navigate('/discover?focus=search');
  };

  const openResume = () => {
    if (!resume?.malId) return;
    const type = resume.type === 'anime' ? 'anime' : 'manga';
    navigate(detailPathFor(type, resume.malId), {
      state: { autoTab: type === 'anime' ? 'episodes' : 'chapters' },
    });
  };

  const startAdultGesture = () => {
    if (!isWhitelisted()) return;
    adultFired.current = false;
    clearTimeout(adultPress.current);
    adultPress.current = setTimeout(() => {
      adultFired.current = true;
      const on = toggleAdultUnlocked();
      if (on === null) return;
      toast({
        duration: 3000,
        title: on ? t('header.adultOnTitle') : t('header.adultOffTitle'),
        description: on ? t('header.adultOnDesc') : t('header.adultOffDesc'),
      });
    }, 1200);
  };
  const cancelAdultGesture = () => clearTimeout(adultPress.current);
  const onLogoClick = (e) => {
    if (adultFired.current) {
      e.preventDefault();
      adultFired.current = false;
    }
  };

  useEffect(() => {
    const open = () => setNovaOpen(true);
    window.addEventListener('zord_open_nova', open);
    window.addEventListener('zord-open-search', openSearch);
    return () => {
      window.removeEventListener('zord_open_nova', open);
      window.removeEventListener('zord-open-search', openSearch);
    };
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'Z') {
        localStorage.clear();
        sessionStorage.clear();
        window.location.href = '/';
      }
      const typing = /input|textarea|select/i.test(e.target?.tagName || '') || e.target?.isContentEditable;
      if (!typing && (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'))) {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [location.pathname]);

  const avatarLetter = String(user?.full_name || user?.email || '?').trim().charAt(0).toUpperCase();
  const avatarUrl = user?.profile_image || null;

  return (
    <>
      {/* direction: ltr forces: ZORD left, actions right regardless of global RTL */}
      <header
        className={`zord-header fixed top-0 left-0 right-0 z-50 flex items-center ${scrolled ? 'is-scrolled' : ''}`}
        style={{
          direction: 'ltr',
          paddingTop: 'var(--safe-top)',
          paddingLeft: 'calc(var(--safe-left) + 10px)',
          paddingRight: 'calc(var(--safe-right) + 10px)',
          height: 'calc(var(--header-h) + var(--safe-top))',
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Link
            to="/"
            className="zord-brand flex items-center gap-2 select-none"
            draggable={false}
            title={isWhitelisted() && !isAdultUnlocked() ? t('header.adultUnlockHint') : undefined}
            onPointerDown={startAdultGesture}
            onPointerUp={cancelAdultGesture}
            onPointerLeave={cancelAdultGesture}
            onPointerCancel={cancelAdultGesture}
            onClick={onLogoClick}
            onContextMenu={(e) => e.preventDefault()}
          >
            <BrandLogo size={34} />
            <span className="zord-wordmark hidden sm:flex flex-col leading-none">
              <span className="text-[13px] font-black tracking-[0.18em] text-white">MY ZORD</span>
              <span className="mt-1 text-[8px] font-bold tracking-[0.22em] text-white/35">ANIME · MANGA</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={openSearch}
            className="zord-search-pill ms-2 hidden md:flex min-w-0 flex-1 max-w-[430px] items-center gap-2"
            aria-label={t('header.searchAria')}
          >
            <Search size={15} className="shrink-0 text-white/45" />
            <span className="min-w-0 flex-1 truncate text-start text-[11.5px] font-bold text-white/45" dir={dir}>
              {t('header.searchPlaceholder')}
            </span>
            <kbd className="zord-kbd shrink-0">⌘K</kbd>
          </button>
        </div>

        <div className="ms-2 flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={openSearch} className="zord-icon-btn md:hidden" aria-label={t('header.searchAria')}>
            <Search size={18} />
          </button>

          {resume?.malId && (
            <button type="button" onClick={openResume} className="zord-icon-btn hidden lg:flex" title={t('header.continue')} aria-label={t('header.continue')}>
              <PlayCircle size={18} />
              <span className="zord-resume-dot" />
            </button>
          )}

          <NotificationsBell />

          <button
            aria-label="Nova"
            onClick={() => setNovaOpen(true)}
            className="zord-nova-btn"
            title="Nova"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="11" fill="rgba(123,63,200,0.25)" />
              <path d="M12 3l1.8 5.4h5.7l-4.6 3.3 1.8 5.5L12 14l-4.7 3.2 1.8-5.5L4.5 8.4h5.7z" fill="#9B5DE5" stroke="#C084FC" strokeWidth="0.5" />
            </svg>
            <span className="hidden lg:inline">Nova</span>
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="zord-avatar"
              aria-label={t('nav.profile')}
              title={user?.full_name || user?.email || t('nav.profile')}
            >
              {avatarUrl
                ? <img src={avatarUrl} alt="" />
                : <span>{avatarLetter}</span>}
              <span className="zord-avatar-dot" />
            </button>
          ) : (
            <Link
              to="/login"
              className="zord-avatar"
              aria-label={t('nav.login')}
              title={t('nav.login')}
            >
              {avatarUrl
                ? <img src={avatarUrl} alt="" />
                : <span>{avatarLetter}</span>}
            </Link>
          )}

          <button type="button" onClick={() => setDrawerOpen(true)} className="zord-icon-btn" aria-label={t('nav.moreTitle')} aria-expanded={drawerOpen} aria-controls="zord-system-drawer">
            <Menu size={18} />
          </button>
        </div>

        <span className="zord-header-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
      </header>

      <SystemDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      {novaLoaded && (
        <Suspense fallback={null}>
          <NovaPanel open={novaOpen} onClose={() => setNovaOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
