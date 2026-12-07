import { Link, useLocation } from 'react-router-dom';
import { Tv, BookOpen, Heart, Compass, LayoutDashboard, CalendarDays } from 'lucide-react';
import { motion } from 'framer-motion';

const navItems = [
  { path: '/dashboard', label: 'الإحصائيات', icon: LayoutDashboard },
  { path: '/schedule', label: 'جدول البث', icon: CalendarDays },
  { path: '/discover', label: 'اكتشف', icon: Compass },
  { path: '/', label: 'قائمة الأنمي', icon: Tv },
  { path: '/manga', label: 'قائمة المانجا', icon: BookOpen },
  { path: '/favorites', label: 'المفضلة', icon: Heart },
];

export default function Sidebar() {
  const location = useLocation();

  return (
    <aside className="hidden lg:flex flex-col w-64 h-screen fixed right-0 top-0 z-40 border-l border-border/30" style={{ background: 'rgba(5,5,5,0.97)', backdropFilter: 'blur(40px)' }}>
      {/* Logo */}
      <div className="h-14 flex items-center px-6 border-b border-border/30">
        <div>
          <h1 className="text-xl font-black text-neon">My Zord</h1>
          <p className="text-[10px] text-muted-foreground/50 -mt-0.5">أرشيفك الأنمي المنفعد</p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <Link key={item.path} to={item.path}>
              <motion.div
                whileHover={{ x: -3 }}
                whileTap={{ scale: 0.97 }}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-150 min-h-[48px] ${
                  isActive
                    ? 'bg-neon/10 border border-neon/20'
                    : 'hover:bg-white/5 border border-transparent'
                }`}
              >
                <Icon
                  size={18}
                  strokeWidth={isActive ? 2.5 : 1.5}
                  className={isActive ? 'text-neon' : 'text-muted-foreground/60'}
                />
                <span className={`text-sm font-medium ${isActive ? 'text-neon' : 'text-muted-foreground/70'}`}>
                  {item.label}
                </span>
                {isActive && (
                  <div className="mr-auto w-1.5 h-1.5 rounded-full bg-neon animate-glow-pulse" />
                )}
              </motion.div>
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-border/20">
        <p className="text-[10px] text-muted-foreground/30 text-center">My Zord v1.0 • أرشيف خاص</p>
      </div>
    </aside>
  );
}