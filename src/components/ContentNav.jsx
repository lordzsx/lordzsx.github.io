import { Link, useLocation } from 'react-router-dom';
import { Home as HomeIcon, BookOpen, CalendarDays, Layers, Zap, Newspaper } from 'lucide-react';
import { useLang } from '@/lib/i18n';

// RTL layout: right→left = الرئيسية | الأخبار | الأحدث | المكتبة | الجدول | المواسم
// (order stays the same in LTR too -- it just reads left→right instead)
const NAV = [
  { path: '/',        key: 'nav.home', icon: HomeIcon },
  { path: '/news',    key: 'nav.news', icon: Newspaper },
  { path: '/latest',  key: 'nav.latest', icon: Zap },
  { path: '/library', key: 'nav.library', icon: BookOpen },
  { path: '/schedule',key: 'nav.schedule', icon: CalendarDays },
  { path: '/seasons', key: 'nav.seasons', icon: Layers },
];

export default function ContentNav() {
  const { pathname } = useLocation();
  const { t } = useLang();

  return (
    <>
      {/* Mobile Bottom Nav */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40"
        style={{ background: 'hsl(var(--background) / 0.94)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', borderTop: '1px solid hsl(var(--border) / 0.6)', paddingBottom: 'var(--safe-bottom)' }}
      >
        <div className="flex items-stretch h-16">
          {NAV.map((item) => {
            const isActive = pathname === item.path || (item.path !== '/' && pathname.startsWith(item.path + '/'));
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className="flex flex-col items-center justify-center flex-1 min-w-0 gap-0.5 active:bg-white/5 transition-colors"
                style={{ WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
              >
                <span className="flex items-center justify-center w-11 h-7 rounded-full transition-all"
                  style={isActive ? { background: 'rgb(var(--neon-rgb) / 0.14)' } : {}}>
                  <Icon
                    size={21}
                    strokeWidth={isActive ? 2.2 : 1.6}
                    style={{ color: isActive ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.4)' }}
                  />
                </span>
                <span
                  className={`text-[10px] ${isActive ? 'font-black' : 'font-medium'}`}
                  style={{ color: isActive ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.45)' }}
                >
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
        style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(20px)', top: 'var(--header-offset)' }}
      >
        {NAV.map((item) => {
          const isActive = pathname === item.path || (item.path !== '/' && pathname.startsWith(item.path + '/'));
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              title={t(item.key)}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl w-full mx-1 transition-all"
              style={isActive ? { background: 'rgb(var(--neon-rgb) / 0.08)' } : {}}
            >
              <Icon
                size={22}
                strokeWidth={1.5}
                style={{ color: isActive ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.35)' }}
              />
              <span
                className="text-[8px] font-bold text-center leading-tight"
                style={{ color: isActive ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.25)' }}
              >
                {t(item.key)}
              </span>
            </Link>
          );
        })}
      </aside>
    </>
  );
}