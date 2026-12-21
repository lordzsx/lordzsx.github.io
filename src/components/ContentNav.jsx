import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Home as HomeIcon, BookOpen, CalendarDays, Layers, Zap, Newspaper,
  LayoutGrid, X, ChevronLeft,
} from 'lucide-react';
import { useLang } from '@/lib/i18n';


// Home sits in the middle of the bar. The remaining destinations keep their
// natural reading order around it: browsing, news and updates on one side,
// the library, schedule and seasons on the other.
// Discover is intentionally absent: the top search button is the single way
// into exploration, so the same destination is not offered twice.
const NAV = [
  { path: '/news',     key: 'nav.news',     icon: Newspaper },
  { path: '/latest',   key: 'nav.latest',   icon: Zap },
  { path: '/',         key: 'nav.home',     icon: HomeIcon, home: true },
  { path: '/library',  key: 'nav.library',  icon: BookOpen },
  { path: '/schedule', key: 'nav.schedule', icon: CalendarDays },
  { path: '/seasons',  key: 'nav.seasons',  icon: Layers },
];

// Mobile gets five equal, readable destinations. Home stays in the middle,
// and the two secondary destinations stay one tap away in "More".
const MOBILE_PRIMARY = [NAV[1], NAV[3], NAV[2], NAV[4], {
  path: '__more', key: 'nav.more', icon: LayoutGrid, more: true,
}];
const MOBILE_MORE = [
  { ...NAV[0], descKey: 'nav.news.desc', accent: '#8B5CF6' },
  { ...NAV[5], descKey: 'nav.seasons.desc', accent: '#22C55E' },
];

function isActivePath(pathname, path) {
  return pathname === path || (path !== '/' && pathname.startsWith(path + '/'));
}

export default function ContentNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t } = useLang();
  const [moreOpen, setMoreOpen] = useState(false);
  const navSeq = useRef(0);

  useEffect(() => { setMoreOpen(false); }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  const moreRouteActive = MOBILE_MORE.some((item) => isActivePath(pathname, item.path));
  const moreActive = moreOpen || moreRouteActive;

  const activeFor = (item) => (
    item.more ? moreActive : isActivePath(pathname, item.path)
  );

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
    const active = activeFor(item);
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

    if (item.more) {
      return (
        <button
          key={item.path}
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          aria-label={t(item.key)}
          aria-expanded={moreOpen}
          aria-controls="zord-more-menu"
          className={className}
          style={{ WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
        >
          {content}
        </button>
      );
    }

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
      {moreOpen && (
        <button
          type="button"
          aria-label={t('nav.close')}
          onClick={() => setMoreOpen(false)}
          className="lg:hidden fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
        />
      )}

      {moreOpen && (
        <motion.div
          id="zord-more-menu"
          role="dialog"
          aria-modal="true"
          aria-label={t('nav.moreTitle')}
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.7 }}
          className="lg:hidden fixed left-3 right-3 z-50 rounded-[26px] border border-white/[0.09] p-3"
          style={{
            bottom: 'calc(var(--safe-bottom) + 86px)',
            background: 'linear-gradient(180deg, rgba(24,24,27,0.99), rgba(8,8,10,0.99))',
            boxShadow: '0 28px 70px -24px rgba(0,0,0,0.98), inset 0 1px 0 rgba(255,255,255,0.06)',
          }}
        >
          <div className="flex items-center justify-between px-1.5 pb-2">
            <div>
              <p className="text-[12px] font-black text-white/90">{t('nav.moreTitle')}</p>
              <p className="mt-0.5 text-[9.5px] text-white/35">{t('nav.moreHint')}</p>
            </div>
            <button
              type="button"
              onClick={() => setMoreOpen(false)}
              aria-label={t('nav.close')}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-white/55 active:scale-95"
            >
              <X size={14} />
            </button>
          </div>

          <div className="space-y-2">
            {MOBILE_MORE.map((item) => {
              const active = isActivePath(pathname, item.path);
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => go(item.path)}
                  aria-current={active ? 'page' : undefined}
                  className="group flex w-full min-w-0 items-center gap-3 rounded-2xl border p-3 text-start transition-transform duration-150 active:scale-[0.985]"
                  style={{
                    background: active
                      ? `linear-gradient(135deg, ${item.accent}26, rgba(255,255,255,0.03))`
                      : 'rgba(255,255,255,0.035)',
                    borderColor: active ? `${item.accent}66` : 'rgba(255,255,255,0.06)',
                  }}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      background: `${item.accent}1f`,
                      color: active ? item.accent : `${item.accent}cc`,
                      boxShadow: active ? `0 0 18px -8px ${item.accent}` : 'none',
                    }}
                  >
                    <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[12px] ${active ? 'font-black' : 'font-bold'}`} style={{ color: active ? '#fff' : 'rgba(255,255,255,0.78)' }}>
                      {t(item.key)}
                    </span>
                    <span className="mt-0.5 block truncate text-[9.5px] font-medium" style={{ color: 'rgba(255,255,255,0.36)' }}>
                      {t(item.descKey)}
                    </span>
                  </span>
                  <ChevronLeft size={14} style={{ color: active ? item.accent : 'rgba(255,255,255,0.22)' }} />
                </button>
              );
            })}
          </div>
        </motion.div>
      )}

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
