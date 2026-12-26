import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home as HomeIcon, BookOpen, CalendarDays, Layers, Rocket, Zap } from 'lucide-react';
import { useLang } from '@/lib/i18n';

// Keep one order on every device: the primary bar should look and behave the
// same on a phone, a laptop and a desktop.
const NAV = [
  { path: '/latest',   key: 'nav.latest',   icon: Zap },
  { path: '/library',  key: 'nav.library',  icon: BookOpen },
  { path: '/',         key: 'nav.home',     icon: HomeIcon },
  { path: '/missions', key: 'nav.missions', icon: Rocket },
  { path: '/schedule', key: 'nav.schedule', icon: CalendarDays },
  { path: '/seasons',  key: 'nav.seasons',  icon: Layers },
];

function isActivePath(pathname, path) {
  return pathname === path || (path !== '/' && pathname.startsWith(path + '/'));
}

export default function ContentNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t } = useLang();
  const navSeq = useRef(0);

  const go = (path) => {
    navSeq.current += 1;
    const same = pathname === path;
    navigate(path, { replace: same, state: { zordNav: `${Date.now()}-${navSeq.current}` } });
    if (same) window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <nav className="zord-bottom-nav fixed inset-x-0 bottom-0 z-50 select-none lg:hidden" style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }} aria-label={t('nav.primary')}>
      <div
        className="relative mx-auto flex h-[64px] w-[calc(100%-24px)] max-w-[560px] items-stretch overflow-hidden rounded-[24px] border border-white/[0.08] px-1.5"
        style={{
          background: 'linear-gradient(180deg, rgba(23,23,26,0.94), rgba(7,7,9,0.98))',
          backdropFilter: 'blur(24px) saturate(150%)',
          WebkitBackdropFilter: 'blur(24px) saturate(150%)',
          boxShadow: '0 16px 36px -18px rgba(0,0,0,0.95), inset 0 1px 0 rgba(255,255,255,0.06)',
        }}
      >
        <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.18), transparent)' }} />
        {NAV.map((item) => {
          const active = isActivePath(pathname, item.path);
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              type="button"
              data-route={item.path}
              onClick={() => go(item.path)}
              aria-current={active ? 'page' : undefined}
              aria-label={t(item.key)}
              className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[18px] transition-transform duration-150 active:scale-[0.97]"
              style={{ WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
            >
              {active && (
                <motion.span
                  layoutId="primary-nav-active"
                  className="absolute inset-x-1 inset-y-1 rounded-[18px]"
                  transition={{ type: 'spring', stiffness: 430, damping: 34, mass: 0.65 }}
                  style={{
                    background: 'linear-gradient(145deg, rgb(var(--neon-rgb) / 0.30), rgb(var(--neon-rgb) / 0.09))',
                    border: '1px solid rgb(var(--neon-rgb) / 0.42)',
                    boxShadow: '0 9px 22px -14px rgb(var(--neon-rgb) / 0.95), inset 0 1px 0 rgba(255,255,255,0.08)',
                  }}
                />
              )}
              <Icon size={21} strokeWidth={active ? 2.3 : 1.7} className="relative z-10" style={{ color: active ? '#fff' : 'rgba(255,255,255,0.42)' }} />
              <span className={`relative z-10 text-[9.5px] leading-none ${active ? 'font-black' : 'font-bold'}`} style={{ color: active ? '#fff' : 'rgba(255,255,255,0.42)' }}>
                {t(item.key)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
