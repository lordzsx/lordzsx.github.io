import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home as HomeIcon, BookOpen, CalendarDays, Layers, Zap, Newspaper, Compass } from 'lucide-react';
import { useLang } from '@/lib/i18n';

const ACCENT = '#DC143C';

// Home sits in the middle of the bar. The remaining destinations keep their
// natural reading order around it: browsing, news and updates on one side,
// the library, schedule and seasons on the other.
const NAV = [
  { path: '/discover', key: 'nav.discover', icon: Compass },
  { path: '/news',     key: 'nav.news',     icon: Newspaper },
  { path: '/latest',   key: 'nav.latest',   icon: Zap },
  { path: '/',         key: 'nav.home',     icon: HomeIcon, home: true },
  { path: '/library',  key: 'nav.library',  icon: BookOpen },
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
  const [previewIndex, setPreviewIndex] = useState(null);
  const itemRefs = useRef([]);
  const dragRef = useRef(null);
  const previewRef = useRef(null);
  const suppressClick = useRef(false);
  const routeIndex = NAV.findIndex((item) => isActivePath(pathname, item.path));

  const previewAt = (clientX) => {
    let best = 0;
    let distance = Infinity;
    itemRefs.current.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const d = Math.abs((r.left + r.width / 2) - clientX);
      if (d < distance) { distance = d; best = i; }
    });
    return best;
  };

  const onDragStart = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragRef.current = { id: e.pointerId, startX: e.clientX, moved: false };
    const link = e.target?.closest?.('a');
    const linkIndex = itemRefs.current.findIndex((el) => el === link);
    previewRef.current = linkIndex >= 0 ? linkIndex : (routeIndex >= 0 ? routeIndex : 0);
    setPreviewIndex(previewRef.current);
  };

  const onDragMove = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved && Math.abs(e.clientX - drag.startX) < 6) return;
    drag.moved = true;
    const next = previewAt(e.clientX);
    if (next !== previewRef.current) {
      previewRef.current = next;
      setPreviewIndex(next);
    }
  };

  const finishDrag = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    const target = previewRef.current;
    previewRef.current = null;
    setPreviewIndex(null);
    if (!drag.moved) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 80);
    if (target != null && target !== routeIndex) navigate(NAV[target].path);
  };

  const cancelDrag = () => {
    dragRef.current = null;
    previewRef.current = null;
    setPreviewIndex(null);
  };

  return (
    <>
      {/* Mobile Bottom Nav */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 select-none"
        style={{ background: 'hsl(var(--background) / 0.98)', borderTop: '1px solid hsl(var(--border) / 0.6)', paddingBottom: 'var(--safe-bottom)', touchAction: 'pan-y' }}
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        onClickCapture={(e) => {
          if (suppressClick.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div className="flex items-stretch h-[70px] px-1">
          {NAV.map((item, index) => {
            const routeActive = isActivePath(pathname, item.path);
            const frameActive = previewIndex == null ? routeActive : previewIndex === index;
            const Icon = item.icon;
            if (item.home) {
              return (
                <Link
                  key={item.path}
                  ref={(el) => { itemRefs.current[index] = el; }}
                  to={item.path}
                  aria-current={routeActive ? 'page' : undefined}
                  className="relative flex flex-col items-center justify-center flex-1 min-w-0"
                  style={{ WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
                >
                  <span
                    className="relative -mt-4 flex items-center justify-center w-[50px] h-[50px] rounded-[19px] transition-all duration-200 active:scale-95"
                    style={{
                      background: frameActive
                        ? 'linear-gradient(145deg, #ff4057 0%, #d31333 55%, #9d0b25 100%)'
                        : 'linear-gradient(145deg, rgba(255,255,255,0.13), rgba(255,255,255,0.035))',
                      border: frameActive ? '1px solid rgba(255,255,255,0.34)' : '1px solid rgba(255,255,255,0.12)',
                      boxShadow: frameActive
                        ? '0 12px 26px -10px rgba(220,20,60,0.95), inset 0 1px 0 rgba(255,255,255,0.38)'
                        : '0 8px 18px -12px rgba(0,0,0,0.9), inset 0 1px 0 rgba(255,255,255,0.12)',
                    }}
                  >
                    {frameActive && (
                      <span className="nav-home-halo absolute inset-0 rounded-[19px] pointer-events-none"
                        style={{ background: ACCENT }} />
                    )}
                    <Icon size={23} strokeWidth={routeActive ? 2.4 : 1.8}
                      style={{ color: routeActive ? '#fff' : 'rgba(255,255,255,0.58)', position: 'relative' }} />
                    {routeActive && <span className="absolute -bottom-1 w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                  <span
                    className={`mt-0.5 text-[9.5px] leading-none ${routeActive ? 'font-black' : 'font-bold'}`}
                    style={{ color: routeActive ? '#fff' : 'rgba(255,255,255,0.48)' }}
                  >
                    {t(item.key)}
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={item.path}
                ref={(el) => { itemRefs.current[index] = el; }}
                to={item.path}
                aria-current={routeActive ? 'page' : undefined}
                className="flex flex-col items-center justify-center flex-1 min-w-0 gap-0.5 active:bg-white/5 active:scale-[0.96] transition-all duration-200"
                style={{ WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
              >
                <span className="relative flex items-center justify-center w-11 h-7 rounded-full transition-all duration-300">
                  {frameActive && (
                    <motion.span
                      layoutId="content-nav-active"
                      className="nav-active-frame absolute inset-0 rounded-full"
                      transition={{ type: 'spring', stiffness: 430, damping: 34, mass: 0.65 }}
                    />
                  )}
                  <Icon size={21} strokeWidth={routeActive ? 2.2 : 1.6}
                    className="relative z-10 transition-transform duration-300"
                    style={{ color: routeActive ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.4)' }} />
                </span>
                <span className={`text-[9.5px] ${routeActive ? 'font-black' : 'font-medium'}`}
                  style={{ color: routeActive ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.45)' }}>
                  {t(item.key)}
                </span>
              </Link>
            );
          })}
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
                    ? 'linear-gradient(145deg, #ff4057 0%, #d31333 55%, #9d0b25 100%)'
                    : 'linear-gradient(145deg, rgba(255,255,255,0.12), rgba(255,255,255,0.03))',
                  border: active ? '1px solid rgba(255,255,255,0.32)' : '1px solid rgba(255,255,255,0.1)',
                  boxShadow: active ? '0 10px 24px -10px rgba(220,20,60,0.95)' : 'inset 0 1px 0 rgba(255,255,255,0.1)',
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
