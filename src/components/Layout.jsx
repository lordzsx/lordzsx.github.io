import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import ZordHeader from './ZordHeader';
import ContentNav from './ContentNav';
import PageErrorBoundary from './PageErrorBoundary';
import { getLayout } from '@/lib/pageLayouts';
import { pageMotion } from '@/lib/motion';
import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import AppEnhancements from './AppEnhancements';

export default function Layout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const layout = getLayout(pathname);
  const showBack = pathname !== '/';
  useEffect(() => {
    const titles = {
      '/': 'My Zord',
      '/news': 'الأخبار | My Zord',
      '/latest': 'الأحدث | My Zord',
      '/library': 'المكتبة | My Zord',
      '/schedule': 'الجدول | My Zord',
      '/seasons': 'المواسم | My Zord',
      '/discover': 'استكشف | My Zord',
      '/settings': 'الإعدادات | My Zord',
    };
    document.title = titles[pathname] || 'My Zord';
  }, [pathname]);

  // Fullscreen pages own the entire screen (no global chrome, no safe-area
  // padding from Layout — the page handles its own back button + insets).
  const mainClass = layout.isFullscreen
    ? 'min-h-dvh'
    : 'min-h-dvh lg:mr-16 xl:mr-20 pt-header-safe pb-nav-safe';

  return (
    <div className="min-h-dvh bg-background font-cairo">
      <AppEnhancements />
      {layout.showGlobalHeader && <ZordHeader />}
      {layout.showBottomNavigation && <ContentNav />}
      {showBack && layout.showGlobalHeader && (
        <button
          onClick={() => navigate(-1)}
          className="fixed right-3 z-[45] w-10 h-10 rounded-full flex items-center justify-center"
          style={{ top: 'calc(var(--safe-top) + 12px)', background: 'rgba(0,0,0,.72)', border: '1px solid rgba(255,255,255,.16)', color: '#fff', backdropFilter: 'blur(12px)' }}
          aria-label="رجوع"
        >
          <ArrowRight size={18} />
        </button>
      )}

      <main className={mainClass}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={pathname}
            {...pageMotion}
          >
            <PageErrorBoundary resetKey={pathname}>
              <Outlet />
            </PageErrorBoundary>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}