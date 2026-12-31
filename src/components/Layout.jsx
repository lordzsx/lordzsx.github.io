import { Suspense, lazy } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import ZordHeader from './ZordHeader';
import ContentNav from './ContentNav';
import PageErrorBoundary from './PageErrorBoundary';
import BackButton from './BackButton';
import DeskRail from './desk/DeskRail';
import { getLayout } from '@/lib/pageLayouts';
import { useDesktop, useRail } from '@/lib/deskRail';
import RouteFallback from './RouteFallback';
import FloatingMiniScreen from './FloatingMiniScreen';
import { pageTurnsOn } from './PageTurnRouter';
import { seoFor } from '@/lib/seo';

const AchievementToasts = lazy(() => import('./AchievementToasts'));

// Pages that start straight with content get their one h1 here, for screen
// readers and search engines; every other page draws its own.
const NO_HEADING = new Set(['/', '/seasons']);

export default function Layout() {
  const location = useLocation();
  const { pathname } = location;
  const navigationType = useNavigationType();
  const layout = getLayout(pathname);
  const desktop = useDesktop();
  const rail = useRail();
  // Bottom-nav taps carry a nonce so the outlet remounts even when the target
  // is the page already on screen. The nav itself lives outside this keyed
  // wrapper, so it stays mounted as a fixed layer above the page.
  const navNonce = location.state?.zordNav || '';
  // Back (browser/back-button "POP") must feel instant — the destination
  // page is usually already familiar, so the entrance fade only reads as
  // lag. Forward navigation ("PUSH") keeps the normal entrance animation.
  const isBack = navigationType === 'POP';
  // The page turn already brings the page in; the CSS entrance is for browsers without it.
  // Its cards come with it, not one by one after it.
  const enter = isBack || pageTurnsOn() ? 'page-return' : 'page-enter';

  // Fullscreen pages own the entire screen (no global chrome, no safe-area
  // padding from Layout — the page handles its own back button + insets).
  // On a computer the menu and the top bar stay, so nobody has to go back first.
  const hasRail = desktop && (!layout.isFullscreen || !!layout.desk);
  const hasHeader = layout.showGlobalHeader || (desktop && (layout.desk === 'over' || layout.desk === 'bar'));
  const mainClass = layout.isFullscreen
    ? `min-h-dvh ${layout.desk === 'bar' ? 'lg:pt-[var(--header-offset)]' : ''}`
    : 'min-h-dvh pt-header-safe pb-nav-safe';

  return (
    <div className="zord-app min-h-dvh bg-background font-cairo" data-rail={hasRail ? rail : 'none'}>
      <span className="window-drag" aria-hidden="true" />
      {hasRail && <DeskRail />}
      {hasHeader && <ZordHeader over={layout.desk === 'over'} />}
      {layout.showBottomNavigation && <ContentNav />}
      <FloatingMiniScreen />
      <Suspense fallback={null}><AchievementToasts /></Suspense>
      {layout.showBackButton && <BackButton />}

      <main className={mainClass}>
        {NO_HEADING.has(pathname) && <h1 className="sr-only">{seoFor(pathname)?.title}</h1>}
        {/* Plain CSS entrance keyed on the route. The old framer-motion
            AnimatePresence (mode="wait") could get stuck at opacity 0 when
            routes changed quickly, leaving every screen black. A CSS
            animation always ends visible, even if it is interrupted. */}
        <div key={`${pathname}:${navNonce}`} className={enter}>
          <PageErrorBoundary resetKey={`${pathname}:${navNonce}`}>
            {/* Suspends inside the shell: the header and bottom bar never blink. */}
            <Suspense fallback={<RouteFallback />}>
              <Outlet />
            </Suspense>
          </PageErrorBoundary>
        </div>
      </main>
    </div>
  );
}