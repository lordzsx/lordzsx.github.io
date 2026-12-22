import { useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Home as HomeIcon, BookOpen, CalendarDays, Layers, Zap,
} from 'lucide-react';
import { useLang } from '@/lib/i18n';


// Home sits in the middle of the bar. Latest and the library sit on one side,
// schedule and seasons on the other. Discover and News are intentionally
// absent: search opens discovery, and News lives in the drawer.
const NAV = [
  { path: '/latest',   key: 'nav.latest',   icon: Zap },
  { path: '/',         key: 'nav.home',     icon: HomeIcon, home: true },
  { path: '/library',  key: 'nav.library',  icon: BookOpen },
  { path: '/schedule', key: 'nav.schedule', icon: CalendarDays },
  { path: '/seasons',  key: 'nav.seasons',  icon: Layers },
];

// Mobile shows all five destinations directly, so nothing is hidden behind
// a "More" menu. News lives in the drawer.
const MOBILE_PRIMARY = [NAV[0], NAV[2], NAV[1], NAV[3], NAV[4]];

function isActivePath(pathname, path) {
  return pathname === path || (path !== '/' && pathname.startsWith(path + '/'));
}

export default function ContentNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t } = useLang();
  const navSeq = useRef(0);

  // The bar is a persistent layer above the route outlet, so a tap only
  // remounts/refreshes the page below it. The navigation nonce is part of
  // the outlet key in Layout; tapping the page you are already on refreshes
  // it too instead of doing nothing.
  const go = (path) => {
    navSeq.current += 1;
    const same = pathname === path;
    navigate(path, { replace: same, state: { zordNav: `${Date.now()}-${navSeq.current}` } });
    if (same) window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderTab = (item) => {
    const active = isActivePath(pathname, item.path);
    const Icon = item.icon;
    const className = 'relative flex flex-1 min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] transition-transform duration-150 active:scale-[0.97]';
    const content = (
      <>
        {active && (
          <motion.span
            layoutId="mobile-nav-active"
            className="absolute inset-x-1 inset-y-1 rounded-[18px]"
            transition={{ type: 'spring', stiffness: 430, damping: 34, mass: 0.65 }}
            style={{
              background: 'linear-gradient(145deg, rgb(var(--neon-rgb) / 0.30), rgb(var(--neon-rgb) / 0.09))',
              border: '1px solid rgb(var(--neon-rgb) / 0.42)',
              boxShadow: '0 9px 22px -14px rgb(var(--neon-rgb) / 0.95), inset 0 1px 0 rgba(255,255,255,0.08)',
            }}
          />
        )}
        <Icon
          size={21}
          strokeWidth={active ? 2.3 : 1.7}
          className="relative z-10"
          style={{ color: active ? '#fff' : 'rgba(255,255,255,0.42)' }}
        />
        <span
          className={`relative z-10 text-[9.5px] leading-none ${active ? 'font-black' : 'font-bold'}`}
          style={{ color: active ? '#fff' : 'rgba(255,255,255,0.42)' }}
        >
          {t(item.key)}
        </span>
      </>
    );

    return (
      <button
        key={item.path}
        type="button"
        onClick={() => go(item.path)}
        aria-current={active ? 'page' : undefined}
        aria-label={t(item.key)}
        className={className}
        style={{ WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
      >
        {content}
      </button>
    );
  };

  return (
    <>
      {/* Mobile Bottom Nav */}
      <nav
        className="lg:hidden fixed inset-x-0 bottom-0 z-50 select-none"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}
        aria-label={t('nav.primary')}
      >
        <div
          className="relative mx-3 flex h-[64px] items-stretch overflow-hidden rounded-[24px] border border-white/[0.08] px-1.5"
          style={{
            background: 'linear-gradient(180deg, rgba(23,23,26,0.94), rgba(7,7,9,0.98))',
            backdropFilter: 'blur(24px) saturate(150%)',
            WebkitBackdropFilter: 'blur(24px) saturate(150%)',
            boxShadow: '0 16px 36px -18px rgba(0,0,0,0.95), inset 0 1px 0 rgba(255,255,255,0.06)',
          }}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-10 top-0 h-px"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.18), transparent)' }}
          />
          {MOBILE_PRIMARY.map(renderTab)}
        </div>
      </nav>

      {/* Desktop Side Rail */}
      <aside
        className="hidden lg:flex fixed right-0 bottom-0 w-16 xl:w-20 z-30 flex-col items-center py-4 gap-2 border-l border-border/20"
        style={{ background: 'rgba(0,0,0,0.96)', top: 'var(--header-offset)' }}
      >
        {NAV.map((item) => {
          const active = isActivePath(pathname, item.path);
          const Icon = item.icon;
          if (item.home) {
            return (
              <Link
                key={item.path}
                to={item.path}
                title={t(item.key)}
                aria-current={active ? 'page' : undefined}
                className="relative flex items-center justify-center w-12 h-12 rounded-2xl transition-all active:scale-95"
                style={{
                  background: active
                    ? 'linear-gradient(145deg, rgb(var(--neon-rgb) / 0.95) 0%, rgb(var(--neon-rgb)) 55%, rgb(var(--neon-rgb) / 0.55) 100%)'
                    : 'linear-gradient(145deg, rgba(255,255,255,0.12), rgba(255,255,255,0.03))',
                  border: active ? '1px solid rgb(var(--neon-rgb) / 0.65)' : '1px solid rgba(255,255,255,0.1)',
                  boxShadow: active ? '0 10px 24px -10px rgb(var(--neon-rgb) / 0.95)' : 'inset 0 1px 0 rgba(255,255,255,0.1)',
                }}
              >
                <Icon size={23} strokeWidth={active ? 2.4 : 1.8}
                  style={{ color: active ? '#fff' : 'rgba(255,255,255,0.58)' }} />
              </Link>
            );
          }
          return (
            <Link
              key={item.path}
              to={item.path}
              title={t(item.key)}
              aria-current={active ? 'page' : undefined}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl w-full mx-1 transition-all active:scale-[0.96]"
              style={{ background: 'transparent' }}
            >
              <span className="relative flex items-center justify-center w-9 h-9 rounded-2xl">
                {active && (
                  <motion.span
                    layoutId="content-nav-active-desktop"
                    className="nav-active-frame absolute inset-0 rounded-2xl"
                    transition={{ type: 'spring', stiffness: 430, damping: 34, mass: 0.65 }}
                  />
                )}
                <Icon size={22} strokeWidth={1.5} className="relative z-10"
                  style={{ color: active ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.35)' }} />
              </span>
              <span className="text-[8px] font-bold text-center leading-tight"
                style={{ color: active ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.25)' }}>
                {t(item.key)}
              </span>
            </Link>
          );
        })}
      </aside>
    </>
  );
}
