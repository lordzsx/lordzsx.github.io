import { Suspense, useRef } from 'react';
import { Outlet, useLocation, useNavigationType, useNavigate } from 'react-router-dom';
import ZordHeader from './ZordHeader';
import ContentNav from './ContentNav';
import PageErrorBoundary from './PageErrorBoundary';
import BackButton from './BackButton';
import { getLayout } from '@/lib/pageLayouts';
import RouteFallback from './RouteFallback';
import FloatingMiniScreen from './FloatingMiniScreen';

const PRIMARY_ROUTES = ['/latest', '/library', '/', '/schedule', '/seasons'];

function primaryIndex(pathname) {
  return PRIMARY_ROUTES.findIndex((path) => path === '/' ? pathname === '/' : (pathname === path || pathname.startsWith(`${path}/`)));
}

function isInHorizontalScroller(el) {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (node.matches?.('[data-no-swipe], [data-zord-overlay]')) return true;
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 4) return true;
    if (/input|textarea|select/i.test(node.tagName || '')) return true;
  }
  return false;
}

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { pathname } = location;
  const navigationType = useNavigationType();
  const swipe = useRef(null);
  const layout = getLayout(pathname);
  // Bottom-nav taps carry a nonce so the outlet remounts even when the target
  // is the page already on screen. The nav itself lives outside this keyed
  // wrapper, so it stays mounted as a fixed layer above the page.
  const navNonce = location.state?.zordNav || '';
  // Back (browser/back-button "POP") must feel instant — the destination
  // page is usually already familiar, so the entrance fade only reads as
  // lag. Forward navigation ("PUSH") keeps the normal entrance animation.
  const isBack = navigationType === 'POP';
  const swipeClass = location.state?.zordSwipe === 'left' ? 'page-swipe-left'
    : location.state?.zordSwipe === 'right' ? 'page-swipe-right' : '';

  const onTouchStart = (event) => {
    if (event.touches.length !== 1 || primaryIndex(pathname) < 0) { swipe.current = null; return; }
    if (isInHorizontalScroller(event.target)) { swipe.current = null; return; }
    const touch = event.touches[0];
    swipe.current = { x: touch.clientX, y: touch.clientY };
  };
  const onTouchEnd = (event) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 76 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    const index = primaryIndex(pathname);
    if (index < 0) return;
    const nextIndex = dx < 0 ? index + 1 : index - 1;
    if (nextIndex < 0 || nextIndex >= PRIMARY_ROUTES.length) return;
    navigate(PRIMARY_ROUTES[nextIndex], { state: { zordNav: `${Date.now()}-swipe`, zordSwipe: dx < 0 ? 'left' : 'right' } });
  };

  // Fullscreen pages own the entire screen (no global chrome, no safe-area
  // padding from Layout — the page handles its own back button + insets).
  const mainClass = layout.isFullscreen
    ? 'min-h-dvh'
    : 'min-h-dvh pt-header-safe pb-nav-safe';

  return (
    <div className="min-h-dvh bg-background font-cairo" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {layout.showGlobalHeader && <ZordHeader />}
      {layout.showBottomNavigation && <ContentNav />}
      <FloatingMiniScreen />
      {layout.showBackButton && <BackButton />}

      <main className={mainClass}>
        {/* Plain CSS entrance keyed on the route. The old framer-motion
            AnimatePresence (mode="wait") could get stuck at opacity 0 when
            routes changed quickly, leaving every screen black. A CSS
            animation always ends visible, even if it is interrupted. */}
        <div key={`${pathname}:${navNonce}`} className={isBack ? swipeClass : swipeClass || 'page-enter'}>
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