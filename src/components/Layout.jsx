import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import ZordHeader from './ZordHeader';
import ContentNav from './ContentNav';
import PageErrorBoundary from './PageErrorBoundary';
import BackButton from './BackButton';
import { getLayout } from '@/lib/pageLayouts';
import { pageMotion } from '@/lib/motion';

export default function Layout() {
  const { pathname } = useLocation();
  const layout = getLayout(pathname);

  // Fullscreen pages own the entire screen (no global chrome, no safe-area
  // padding from Layout — the page handles its own back button + insets).
  const mainClass = layout.isFullscreen
    ? 'min-h-dvh'
    : 'min-h-dvh lg:mr-16 xl:mr-20 pt-header-safe pb-nav-safe';

  return (
    <div className="min-h-dvh bg-background font-cairo">
      {layout.showGlobalHeader && <ZordHeader />}
      {layout.showBottomNavigation && <ContentNav />}
      {layout.showBackButton && <BackButton />}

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