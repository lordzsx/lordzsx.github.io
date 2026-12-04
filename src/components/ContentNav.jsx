import { Link, useLocation } from 'react-router-dom';
import { Home as HomeIcon, BookOpen, CalendarDays, Layers, Zap } from 'lucide-react';

// RTL layout: right→left = الرئيسية | الأحدث | المكتبة | الجدول | المواسم
// Discover remains reachable via the burger menu (SystemDrawer) on all viewports.
const NAV = [
  { path: '/',        label: 'الرئيسية', icon: HomeIcon },
  { path: '/latest',  label: 'الأحدث',  icon: Zap },
  { path: '/library', label: 'المكتبة', icon: BookOpen },
  { path: '/schedule',label: 'الجدول', icon: CalendarDays },
  { path: '/seasons', label: 'المواسم', icon: Layers },
];

export default function ContentNav() {
  const { pathname } = useLocation();

  return (
    <>
      {/* Mobile Bottom Nav */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40"
        style={{ background: '#000000', borderTop: '1px solid rgba(255,255,255,0.07)', paddingBottom: 'var(--safe-bottom)' }}
      >
        <div className="flex items-stretch h-16">
          {NAV.map((item) => {
            const isActive = pathname === item.path;
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className="flex flex-col items-center justify-center flex-1 gap-1 active:bg-white/5 transition-colors"
                style={{ WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
              >
                <Icon
                  size={22}
                  strokeWidth={1.5}
                  style={{ color: isActive ? '#39FF14' : 'rgba(255,255,255,0.35)' }}
                />
                <span
                  className="text-[10px] font-medium"
                  style={{ color: isActive ? '#39FF14' : 'rgba(255,255,255,0.35)' }}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Desktop Side Rail */}
      <aside
        className="hidden lg:flex fixed right-0 bottom-0 w-16 xl:w-20 z-30 flex-col items-center py-4 gap-2 border-l border-border/20"
        style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(20px)', top: 'var(--header-offset)' }}
      >
        {NAV.map((item) => {
          const isActive = pathname === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              title={item.label}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl w-full mx-1 transition-all"
              style={isActive ? { background: 'rgba(57,255,20,0.08)' } : {}}
            >
              <Icon
                size={22}
                strokeWidth={1.5}
                style={{ color: isActive ? '#39FF14' : 'rgba(255,255,255,0.35)' }}
              />
              <span
                className="text-[8px] font-bold text-center leading-tight"
                style={{ color: isActive ? '#39FF14' : 'rgba(255,255,255,0.25)' }}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </aside>
    </>
  );
}