import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import ZordHeader from './ZordHeader';
import ContentNav from './ContentNav';
import PageErrorBoundary from './PageErrorBoundary';
import BackButton from './BackButton';
import { getLayout } from '@/lib/pageLayouts';

export default function Layout() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const layout = getLayout(pathname);
  // Back (browser/back-button "POP") must feel instant — the destination
  // page is usually already familiar, so the entrance fade only reads as
  // lag. Forward navigation ("PUSH") keeps the normal entrance animation.
  const isBack = navigationType === 'POP';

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
        {/* Plain CSS entrance keyed on the route. The old framer-motion
            AnimatePresence (mode="wait") could get stuck at opacity 0 when
            routes changed quickly, leaving every screen black. A CSS
            animation always ends visible, even if it is interrupted. */}
        <div key={pathname} className={isBack ? '' : 'page-enter'}>
          <PageErrorBoundary resetKey={pathname}>
            <Outlet />
          </PageErrorBoundary>
        </div>
      </main>
    </div>
  );
}