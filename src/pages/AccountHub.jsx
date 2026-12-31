import { Suspense } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { UserCircle, BarChart3, Trophy } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';
import { useLang } from '@/lib/i18n';
import { lazyPage } from '@/lib/lazyPage';

const Profile = lazyPage(() => import('./Profile'));
const Dashboard = lazyPage(() => import('./Dashboard'));
const Achievements = lazyPage(() => import('./Achievements'));
// All tabs come with the hub, so none of them opens on a spinner.
Profile.preload().catch(() => {});
Dashboard.preload().catch(() => {});
Achievements.preload().catch(() => {});

/** Profile, statistics and achievements in one page with a tab bar. */
export default function AccountHub() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const TABS = [
    { path: '/profile', label: t('hub.tab.profile'), Icon: UserCircle, C: Profile },
    { path: '/dashboard', label: t('hub.tab.dashboard'), Icon: BarChart3, C: Dashboard },
    { path: '/achievements', label: t('hub.tab.achievements'), Icon: Trophy, C: Achievements },
  ];
  const active = TABS.find(t2 => pathname.startsWith(t2.path)) || TABS[0];
  const Page = active.C;
  return (
    <div dir={dir}>
      <div className="sticky top-header-safe z-30 sticky-bar">
        <div className="page-x grid grid-cols-3 gap-1.5 py-2.5 lg:flex lg:[&>button]:px-6">
          {TABS.map(({ path, label, Icon }) => {
            const on = active.path === path;
            return (
              <button key={path} onClick={() => navigate(path, { replace: true })}
                className={`relative flex items-center justify-center gap-1.5 h-10 rounded-xl text-[12px] font-black border transition-colors ${on ? 'border-transparent text-primary-foreground' : 'border-white/[0.07] text-white/60'}`}>
                {on && <motion.span layoutId="hub-tab" transition={indicatorTransition} className="absolute inset-0 rounded-xl" style={{ background: 'linear-gradient(90deg, rgb(var(--neon-rgb) / 0.95), rgb(var(--neon-rgb)))' }} />}
                <Icon size={14} className="relative" /> <span className="relative">{label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <Suspense fallback={<div role="status" aria-busy="true" className="space-y-3 px-4 pt-4"><span className="block h-32 rounded-2xl shimmer" /><span className="block h-20 rounded-2xl shimmer" /><span className="block h-48 rounded-2xl shimmer" /></div>}>
        <Page />
      </Suspense>
    </div>
  );
}
