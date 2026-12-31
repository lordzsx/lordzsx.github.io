import { useState, useEffect, lazy, Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, CalendarDays, Home as HomeIcon, Layers, Menu, MessageCircle, Search, Zap } from 'lucide-react';
import OrionMark from './orion/OrionMark';
import SystemDrawer from './SystemDrawer';
import NotificationsBell from './NotificationsBell';
import BrandLogo from './BrandLogo';
import SearchPopover from './SearchPopover';
import RepairCenter from './repair/RepairCenter';
// The AI panel (and its Markdown renderer) loads only the first time it is opened.
const NovaPanel = lazy(() => import('./NovaPanel'));
const OrionPanel = lazy(() => import('./orion/OrionPanel'));
const InstallSheet = lazy(() => import('./InstallSheet'));
import { useBadge } from '@/lib/chat/live';
import { useAuth } from '@/lib/AuthContext';
import { currentManager } from '@/lib/siteAgents';
import { useLang } from '@/lib/i18n';

const DESKTOP_NAV = [
  { path: '/latest', key: 'nav.latest', Icon: Zap },
  { path: '/library', key: 'nav.library', Icon: BookOpen },
  { path: '/', key: 'nav.home', Icon: HomeIcon },
  { path: '/schedule', key: 'nav.schedule', Icon: CalendarDays },
  { path: '/seasons', key: 'nav.seasons', Icon: Layers },
];

function navActive(pathname, path) {
  return pathname === path || (path !== '/' && pathname.startsWith(path + '/'));
}

export function isNewKSA(dateStr) {
  if (!dateStr) return false;
  const ksaOffset = 3 * 60 * 60 * 1000;
  const nowKSA = Date.now() + ksaOffset;
  return (nowKSA - new Date(dateStr).getTime()) < 24 * 60 * 60 * 1000;
}

/** Messages waiting for me, and people who want to add me. */
function ChatButton({ label }) {
  const { chats, asks } = useBadge();
  const n = chats + asks;
  return (
    <Link to="/chat" className="zord-icon-btn relative" aria-label={n ? `${label} (${n})` : label} title={label}>
      <MessageCircle size={18} />
      {n > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-primary px-1 text-[10px] font-black text-primary-foreground">{n > 99 ? '99+' : n}</span>}
    </Link>
  );
}

export default function ZordHeader() {
  const { t, dir, lang } = useLang();
  const { user } = useAuth();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [novaOpen, setNovaOpen] = useState(false);
  const [novaLoaded, setNovaLoaded] = useState(false);
  // Managers get Orion behind the assistant button, with Nova one tap away.
  const [managerId, setManagerId] = useState('');
  const manager = !!managerId && managerId === user?.id;
  const [orionOpen, setOrionOpen] = useState(false);
  const [orionLoaded, setOrionLoaded] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [installLoaded, setInstallLoaded] = useState(false);
  const [repairOpen, setRepairOpen] = useState(false);
  const [repairIssue, setRepairIssue] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => { if (novaOpen) setNovaLoaded(true); }, [novaOpen]);
  useEffect(() => { if (orionOpen) setOrionLoaded(true); }, [orionOpen]);
  useEffect(() => { if (installOpen) setInstallLoaded(true); }, [installOpen]);
  useEffect(() => {
    const id = user?.id;
    if (!id) return undefined;
    let live = true;
    currentManager().then((me) => { if (live) setManagerId(me ? id : ''); });
    return () => { live = false; };
  }, [user?.id]);

  const openSearch = () => setSearchOpen(true);

  useEffect(() => {
    const open = () => setNovaOpen(true);
    const openInstall = () => setInstallOpen(true);
    const openRepair = (event) => {
      setRepairIssue(String(event?.detail?.issue || ''));
      setRepairOpen(true);
    };
    window.addEventListener('zord_open_nova', open);
    window.addEventListener('zord-open-search', openSearch);
    window.addEventListener('zord-open-repair', openRepair);
    window.addEventListener('zord-open-install', openInstall);
    return () => {
      window.removeEventListener('zord_open_nova', open);
      window.removeEventListener('zord-open-search', openSearch);
      window.removeEventListener('zord-open-repair', openRepair);
      window.removeEventListener('zord-open-install', openInstall);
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


  return (
    <>
      {/* Fixed left-to-right order: the mark on the left, the actions on the right. */}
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
            onContextMenu={(e) => e.preventDefault()}
          >
            <BrandLogo size={34} />
            <span className="zord-wordmark hidden sm:flex flex-col leading-none">
              <span className="text-[8px] font-bold tracking-[0.22em] text-white/35">ANIME · MANGA</span>
            </span>
          </Link>


          <button
            type="button"
            onClick={openSearch}
            className="zord-search-pill ms-2 hidden min-w-0 flex-1 items-center gap-2 md:flex max-w-[430px]"
            aria-label={t('header.searchAria')}
          >
            <Search size={15} className="shrink-0" style={{ color: 'rgb(var(--neon-rgb) / 0.8)' }} />
            <span className="min-w-0 flex-1 truncate text-start text-[11.5px] font-bold text-white/50" dir={dir}>
              {t('header.searchPlaceholder')}
            </span>
            <kbd className="zord-kbd zord-mouse-only shrink-0">⌘K</kbd>
          </button>
        </div>

  
        <nav className="me-1 hidden items-center gap-0.5 lg:flex" aria-label={t('nav.primary')}>
            {[...DESKTOP_NAV].reverse().map(({ path, key, Icon }) => {
              const active = navActive(location.pathname, path);
              return (
                <Link key={path} to={path} title={t(key)} aria-label={t(key)}
                  className={`relative flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-[10.5px] font-black transition-colors ${
                    active ? 'text-white' : 'text-white/50 hover:bg-white/[0.06] hover:text-white'
                  }`}
                  style={active ? {
                    background: 'linear-gradient(145deg, rgb(var(--neon-rgb) / 0.18), rgb(var(--neon-rgb) / 0.035))',
                    border: '1px solid rgb(var(--neon-rgb) / 0.38)',
                    boxShadow: '0 8px 20px -14px rgb(var(--neon-rgb) / 0.9)',
                  } : undefined}>
                  <Icon size={15} strokeWidth={active ? 2.3 : 1.8} style={{ color: active ? 'rgb(var(--neon-rgb))' : undefined }} />
                  <span className="hidden lg:inline">{t(key)}</span>
                </Link>
              );
            })}
          </nav>
        <div className="ms-2 flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={openSearch} className="zord-icon-btn md:hidden" aria-label={t('header.searchAria')}>
            <Search size={18} />
          </button>

          <ChatButton label={t('drawer.nav.chat')} />

          <NotificationsBell />

          <button
            aria-label={manager ? 'Orion' : 'Nova'}
            onClick={() => (manager ? setOrionOpen(true) : setNovaOpen(true))}
            className={`zord-nova-btn ${manager ? 'is-team' : ''}`}
            title={manager ? t('orion.tagline') : 'Nova'}
          >
            {manager ? <OrionMark size={19} aria-hidden="true" /> : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="11" fill="rgba(123,63,200,0.25)" />
              <path d="M12 3l1.8 5.4h5.7l-4.6 3.3 1.8 5.5L12 14l-4.7 3.2 1.8-5.5L4.5 8.4h5.7z" fill="#9B5DE5" stroke="#C084FC" strokeWidth="0.5" />
            </svg>}
            <span className="hidden lg:inline">{manager ? 'Orion' : 'Nova'}</span>
          </button>

          <button type="button" onClick={() => setDrawerOpen(true)} className="zord-icon-btn" aria-label={t('nav.moreTitle')} aria-expanded={drawerOpen} aria-controls="zord-system-drawer">
            <Menu size={18} />
          </button>
        </div>

        <span className="zord-header-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
      </header>

      <SearchPopover open={searchOpen} onClose={() => setSearchOpen(false)} />
      <SystemDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <RepairCenter open={repairOpen} onClose={() => setRepairOpen(false)} initialIssue={repairIssue} />
      {orionLoaded && manager && (
        <Suspense fallback={null}>
          <OrionPanel open={orionOpen} onClose={() => setOrionOpen(false)} />
        </Suspense>
      )}
      {installLoaded && <Suspense fallback={null}><InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} /></Suspense>}
      {novaLoaded && (
        <Suspense fallback={null}>
          <NovaPanel open={novaOpen} onClose={() => setNovaOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
