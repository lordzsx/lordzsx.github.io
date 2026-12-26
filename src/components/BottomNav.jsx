import { Link, useLocation } from 'react-router-dom';
import { Library, Compass, CalendarDays, Layers, Rocket, Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import { useLang } from '@/lib/i18n';

const navItems = [
  { path: '/seasons', key: 'nav.seasons', icon: Layers },
  { path: '/missions', key: 'nav.missions', icon: Rocket },
  { path: '/schedule', key: 'nav.schedule', icon: CalendarDays },
  { path: '/discover', key: 'nav.discover', icon: Compass },
  { path: '/library', key: 'nav.library', icon: Library },
  { path: '/', key: 'nav.latest', icon: Zap },
];

export default function BottomNav() {
  const location = useLocation();
  const { t } = useLang();

  return (
    <nav className="bottom-nav lg:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-border/30" style={{ background: 'hsl(var(--background) / 0.92)', backdropFilter: 'blur(30px)' }}>
      <div className="flex items-center h-16 px-1 overflow-x-auto scrollbar-hide">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              className="flex flex-col items-center justify-center flex-shrink-0 flex-1 min-w-[48px] min-h-[56px] px-1 py-2"
            >
              <motion.div
                whileTap={{ scale: 0.8 }}
                className="flex flex-col items-center gap-0.5"
              >
                <div className={`flex items-center justify-center w-10 h-7 rounded-xl transition-all duration-200 ${
                  isActive ? 'bg-primary/15' : ''
                }`}>
                  <Icon
                    size={isActive ? 22 : 20}
                    strokeWidth={isActive ? 2.5 : 1.5}
                    className={isActive ? 'text-primary' : 'text-muted-foreground/60'}
                  />
                </div>
                <span className={`text-[9px] font-medium transition-colors ${isActive ? 'text-primary' : 'text-muted-foreground/50'}`}>
                  {t(item.key)}
                </span>
              </motion.div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}