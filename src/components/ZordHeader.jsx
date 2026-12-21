import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Menu, Search } from 'lucide-react';
import SystemDrawer from './SystemDrawer';
import GlobalSearch from './GlobalSearch';
import NotificationsBell from './NotificationsBell';
// The AI panel (and its Markdown renderer) loads only the first time it is opened.
const NovaPanel = lazy(() => import('./NovaPanel'));
import { useToast } from '@/components/ui/use-toast';
import { isWhitelisted, isAdultUnlocked, toggleAdultUnlocked } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';

export function isNewKSA(dateStr) {
  if (!dateStr) return false;
  const ksaOffset = 3 * 60 * 60 * 1000;
  const nowKSA = Date.now() + ksaOffset;
  return (nowKSA - new Date(dateStr).getTime()) < 24 * 60 * 60 * 1000;
}

export default function ZordHeader() {
  const { t } = useLang();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [novaOpen, setNovaOpen] = useState(false);
  const [novaLoaded, setNovaLoaded] = useState(false);
  useEffect(() => { if (novaOpen) setNovaLoaded(true); }, [novaOpen]);
  const { toast } = useToast();
  const adultPress = useRef(null);
  const adultFired = useRef(false);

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
    const openSearch = () => setSearchOpen(true);
    window.addEventListener('zord_open_nova', open);
    window.addEventListener('zord-open-search', openSearch);
    return () => {
      window.removeEventListener('zord_open_nova', open);
      window.removeEventListener('zord-open-search', openSearch);
    };
  }, []);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'Z') {
        localStorage.clear();
        sessionStorage.clear();
        window.location.href = '/';
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const btnStyle = {
    background: '#111111',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 14,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    WebkitTapHighlightColor: 'transparent',
    userSelect: 'none',
  };

  return (
    <>
      {/* direction: ltr forces: ZORD left, buttons right (Q → Nova → ≡) regardless of global RTL */}
      <header
        className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between"
        style={{
          background: 'hsl(var(--background))',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          direction: 'ltr',
          paddingTop: 'var(--safe-top)',
          paddingLeft: 'calc(var(--safe-left) + 12px)',
          paddingRight: 'calc(var(--safe-right) + 12px)',
          height: 'calc(var(--header-h) + var(--safe-top))',
        }}
      >
        {/* Logo — always far left */}
        <a
          href="/"
          className="flex items-center gap-2 select-none"
          style={{ textDecoration: 'none' }}
          draggable={false}
          title={isWhitelisted() && !isAdultUnlocked() ? t('header.adultUnlockHint') : undefined}
          onPointerDown={startAdultGesture}
          onPointerUp={cancelAdultGesture}
          onPointerLeave={cancelAdultGesture}
          onPointerCancel={cancelAdultGesture}
          onClick={onLogoClick}
          onContextMenu={(e) => e.preventDefault()}
        >
          <img decoding="async" src="/my-zord-logo-160.jpg" alt="My Zord" width={38} height={38} draggable={false}
            style={{ borderRadius: 11, boxShadow: '0 0 14px rgba(220,20,60,0.45)', border: '1px solid rgba(220,20,60,0.35)' }} />
          <span className="font-black select-none" style={{ fontSize: 19, letterSpacing: 0.5, lineHeight: 1 }}>
            <span style={{ color: '#ffffff' }}>My </span>
            <span style={{ color: '#DC143C' }}>Zord</span>
          </span>
        </a>

        {/* Buttons far right: [Q] [Nova] [≡] */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>

          {/* Notifications */}
          <NotificationsBell />

          {/* Search */}
          <button
            onClick={() => setSearchOpen(true)}
            style={{ ...btnStyle, width: 46, height: 46 }}
            onTouchStart={() => {}}
          >
            <Search size={20} color="rgba(255,255,255,0.85)" strokeWidth={2} />
          </button>

          {/* Nova */}
          <button
            aria-label="Nova"
            onClick={() => setNovaOpen(true)}
            style={{ ...btnStyle, paddingLeft: 12, paddingRight: 12, height: 46, gap: 7 }}
            onTouchStart={() => {}}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="11" fill="rgba(123,63,200,0.25)" />
              <path
                d="M12 3l1.8 5.4h5.7l-4.6 3.3 1.8 5.5L12 14l-4.7 3.2 1.8-5.5L4.5 8.4h5.7z"
                fill="#9B5DE5"
                stroke="#C084FC"
                strokeWidth="0.5"
              />
            </svg>
            <span style={{ color: 'rgba(255,255,255,0.9)', fontWeight: 700, fontSize: 15 }}>Nova</span>
          </button>

          {/* Menu — far right */}
          <button
            onClick={() => setDrawerOpen(true)}
            style={{ ...btnStyle, width: 46, height: 46 }}
            onTouchStart={() => {}}
          >
            <Menu size={20} color="rgba(255,255,255,0.85)" strokeWidth={2} />
          </button>

        </div>
      </header>

      <SystemDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
      {novaLoaded && (
        <Suspense fallback={null}>
          <NovaPanel open={novaOpen} onClose={() => setNovaOpen(false)} />
        </Suspense>
      )}
    </>
  );
}