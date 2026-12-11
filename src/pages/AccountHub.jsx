import { lazy, Suspense } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { UserCircle, BarChart3, Settings as SettingsIcon } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';

const Profile = lazy(() => import('./Profile'));
const Dashboard = lazy(() => import('./Dashboard'));
const Settings = lazy(() => import('./Settings'));

const TABS = [
  { path: '/profile', label: 'الملف الشخصي', Icon: UserCircle, C: Profile },
  { path: '/dashboard', label: 'الإحصائيات', Icon: BarChart3, C: Dashboard },
  { path: '/settings', label: 'الإعدادات', Icon: SettingsIcon, C: Settings },
];

/** Profile, statistics and settings in one page with a tab bar. */
export default function AccountHub() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const active = TABS.find(t => pathname.startsWith(t.path)) || TABS[0];
  const Page = active.C;
  return (
    <div dir="rtl">
      <div className="sticky top-header-safe z-30 sticky-bar">
        <div className="page-x grid grid-cols-3 gap-1.5 py-2.5">
          {TABS.map(({ path, label, Icon }) => {
            const on = active.path === path;
            return (
              <button key={path} onClick={() => navigate(path, { replace: true })}
                className={`relative flex items-center justify-center gap-1.5 h-10 rounded-xl text-[12px] font-black border transition-colors ${on ? 'border-transparent text-white' : 'border-white/[0.07] text-white/60'}`}>
                {on && <motion.span layoutId="hub-tab" transition={indicatorTransition} className="absolute inset-0 rounded-xl" style={{ background: 'linear-gradient(90deg,#b91c1c,#dc2626)' }} />}
                <Icon size={14} className="relative" /> <span className="relative">{label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <Suspense fallback={<div className="flex justify-center py-20"><div className="w-7 h-7 border-[3px] border-border border-t-primary rounded-full animate-spin" /></div>}>
        <Page />
      </Suspense>
    </div>
  );
}
