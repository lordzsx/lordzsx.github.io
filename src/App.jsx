import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { useAppearance, getAppearance } from '@/lib/appearance';
import { getPref } from '@/lib/prefs';
import SplashScreen from './components/SplashScreen';
import { initEcoMode } from './lib/ecoMode';
import { initAutoComplete } from './lib/autoComplete';
import PinLock, { isPinEnabled } from './components/PinLock';
import { useState, useEffect, useRef, lazy, Suspense, useCallback, useSyncExternalStore } from 'react';
import { handleIncomingFCMMessage } from '@/lib/fcmNotifications';
import { prefetchCommon } from '@/lib/prefetch';
import { checkNewEpisodes } from '@/lib/episodeChecker';
import Layout from './components/Layout';
import ScrollMemory from './components/ScrollMemory';
import WelcomeVideo from './components/WelcomeVideo';
import { APP_VERSION as CURRENT_VERSION } from './lib/releaseNotes';
// The changelog popup (and the changelog data) download only when this version is unseen.
const UpdatePopup = lazy(() => import('./components/UpdatePopup'));
const hasUnseenVersion = () => { try { return localStorage.getItem('zord_seen_version') !== CURRENT_VERSION; } catch { return false; } };
import ForceUpdate from './components/ForceUpdate';
import QuickActionsHost from './components/QuickActionsHost';
import GlobalErrorToast from './components/diagnostics/GlobalErrorToast';
import MultiSelectBar from './components/MultiSelectBar';
import DesktopShortcuts from './components/DesktopShortcuts';
import DesktopContextMenu from './components/DesktopContextMenu';
import DesktopInputEnhancements from './components/DesktopInputEnhancements';
import DesktopTools from './components/DesktopTools';
import FranchiseAskHost from './components/work/FranchiseAskHost';
import { runFranchiseBackfill } from './lib/franchiseSync';
import { updateLibraryOnce } from './lib/libraryUpdater';
import { scheduleAiringReminders } from './lib/airingReminders';
import { maybeShowWeeklyDigest } from './lib/weeklyDigest';
const Settings = lazy(() => import('./pages/Settings'));
import { checkNewsForLibrary } from './lib/newsNotifier';
import { subscribeAdult, getAdultVersion, isBlocked } from './lib/contentFilter';
import { isBootPath } from './lib/bootPath';
import { LAST_ROUTE_KEY, restorableRoute, saveLastRoute, isColdStartEntry } from './lib/lastRoute';
import { classifyMissingLibraryRows, scheduleLibraryClassification } from './lib/libraryClassifier';
import { initSilentCache } from './lib/media/silentCache';
import { base44 } from '@/api/base44Client';
import { rememberAccount } from '@/lib/accountsStore';
import Home from './pages/Home';

// Every other page is code-split: the app opens on the home screen only,
// and each route loads its own chunk the first time it is opened.
const Anime = lazy(() => import('./pages/Anime.jsx'));
const Manga = lazy(() => import('./pages/Manga.jsx'));
const Discover = lazy(() => import('./pages/Discover'));
const DiscoverSectionPage = lazy(() => import('./pages/DiscoverSectionPage'));
const AnimeDetail = lazy(() => import('./pages/AnimeDetail.jsx'));
const ExternalWorkDetail = lazy(() => import('./pages/ExternalWorkDetail.jsx'));
const Favorites = lazy(() => import('./pages/Favorites'));
const Schedule = lazy(() => import('./pages/Schedule'));
const ActivityLog = lazy(() => import('./pages/ActivityLog'));
const Seasons = lazy(() => import('./pages/Seasons'));
const SeasonYearPicker = lazy(() => import('./pages/SeasonYearPicker'));
const ChronoDrop = lazy(() => import('./pages/ChronoDrop'));
const CharacterDetail = lazy(() => import('./pages/CharacterDetail'));
const CharactersDirectory = lazy(() => import('./pages/CharactersDirectory'));
const Movies = lazy(() => import('./pages/Movies'));
const MovieDetail = lazy(() => import('./pages/MovieDetail'));
const AccountHub = lazy(() => import('./pages/AccountHub'));
const LatestReleases = lazy(() => import('./pages/LatestReleases'));
const History = lazy(() => import('./pages/History'));
const Search = lazy(() => import('./pages/Search'));
const News = lazy(() => import('./pages/News'));
const NewsArticle = lazy(() => import('./pages/NewsArticle'));
const Library = lazy(() => import('./pages/Library'));
const NotificationSettings = lazy(() => import('./pages/NotificationSettings'));
const Admin = lazy(() => import('./pages/Admin'));
const About = lazy(() => import('./pages/About'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

// Set once the logo intro has played on this device.
const INTRO_SEEN_KEY = 'zord_intro_seen';

const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

const Spinner = () => (
  <div className="fixed inset-0 z-[240] flex flex-col items-center justify-center gap-3 bg-[#050506]" role="status" aria-live="polite">
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(120,0,18,.24),transparent_58%)]" />
    <div className="relative flex h-12 w-12 items-center justify-center">
      <span className="absolute inset-0 rounded-full border-2 border-white/10" />
      <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent" style={{ borderTopColor: '#DC143C' }} />
      <span className="text-sm font-black tracking-tight text-white/85">Z</span>
    </div>
    <p className="text-[13px] font-black tracking-[0.24em] text-white">MY ZORD</p>
    <div className="relative h-1 w-36 overflow-hidden rounded-full bg-white/10">
      <span className="absolute inset-y-0 w-1/2 animate-pulse rounded-full" style={{ background: 'linear-gradient(90deg, transparent, #DC143C, transparent)' }} />
    </div>
  </div>
);

function AuthPages() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const { pathname } = useLocation();
  const devPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('preview');
  console.log('[zord dev] AuthPages', { devPreview, isAuthenticated, isLoadingAuth, pathname, search: window.location.search });
  if (devPreview) {
    const dest = new URLSearchParams(window.location.search).get('from_url') || '/';
    return <Navigate to={dest} replace />;
  }
  if (isLoadingAuth) return <Spinner />;
  // already signed in: login/register send you home (reset-password still works)
  const params = new URLSearchParams(window.location.search);
  const adding = params.get('add') === '1';
  if (isAuthenticated && pathname !== '/reset-password' && !adding) {
    // Keep the destination the login form was opened for instead of always
    // dropping the user on home (and never bounce back to /login).
    let dest = '/';
    try {
      const u = new URL(params.get('from_url') || '/', window.location.origin);
      if (u.origin === window.location.origin && !u.pathname.startsWith('/login')) dest = u.pathname + u.search + u.hash;
    } catch { /* keep home */ }
    window.location.replace(dest);
    return null;
  }
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
      </Routes>
    </Suspense>
  );
}

// Restores the last page on a cold launch, then falls back to the page chosen
// in Settings. If the app is only backgrounded, React Router keeps the current
// page mounted, so the reader returns exactly where they were.
function StartPage() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  useEffect(() => {
    try {
      // Deep links and PWA shortcuts keep their destination; only the app's
      // own "/" entry point restores the last page (then the configured start
      // page when there is no saved page yet).
      if (!isColdStartEntry(pathname, search)) return;
      const rawLast = localStorage.getItem(LAST_ROUTE_KEY);
      const last = restorableRoute(rawLast);
      if (rawLast !== null && last) {
        // The reader's last page was Home; stay there instead of treating it
        // as "no page" and jumping to the start page chosen in Settings.
        if (last === '/') return;
        // A remembered restricted work stays in zord_blocked_ids. If the last
        // page was one of them, restore the app on Home instead of reopening
        // the dead "hidden work" screen on every launch.
        const blockedWork = /^\/(?:discover\/)?(anime|manga)\/(\d+)/.exec(last)
          || /^\/movies\/(\d+)/.exec(last);
        const blockedKey = blockedWork
          ? { mal_id: blockedWork[2] || blockedWork[1], section: blockedWork[2] ? blockedWork[1] : 'anime' }
          : null;
        if (blockedKey && isBlocked(blockedKey)) {
          localStorage.removeItem(LAST_ROUTE_KEY);
          return;
        }
        // Other blocked works (genre/title rules) are caught once their data
        // arrives. Mark the navigation so the detail page sends the user home.
        navigate(last, { replace: true, state: { restoredRoute: true } });
        return;
      }
      const start = getAppearance().startPage;
      const map = { news: '/news', discover: '/discover', library: '/library', latest: '/latest', seasons: '/seasons' };
      if (map[start]) navigate(map[start], { replace: true });
    } catch { /* ignore */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function RouteWatcher({ onChange }) {
  const { pathname, search } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    onChange(pathname);
    // The first pass may be the cold-launch entry URL ("/"). Saving that
    // before StartPage reads the saved route would erase the page we want to
    // restore; a real deep-link entry, however, should become the new last
    // route immediately.
    const route = restorableRoute(`${pathname}${search}`);
    if (first.current) {
      first.current = false;
      if (pathname !== '/' && route) saveLastRoute(route);
      return;
    }
    if (route) saveLastRoute(route);
  }, [pathname, search, onChange]);
  return null;
}

function LegacyDetailRedirect({ type, autoTab }) {
  const { id } = useParams();
  const location = useLocation();
  // Keep restoredRoute so a blocked legacy URL (/anime/:id) still sends the
  // user home instead of losing the cold-start marker on this redirect. A URL
  // that is itself the boot URL is also treated as a restored page.
  const bootEntry = isBootPath(`${location.pathname}${location.search}`);
  return <Navigate to={`/discover/${type}/${id}`} state={{ ...location.state, autoTab, ...(bootEntry ? { restoredRoute: true } : {}) }} replace />;
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();
  const { pathname } = useLocation();
  // Remount the routed page when +18 visibility changes, so every list
  // refetches/filters immediately instead of keeping stale cards.
  const adultVersion = useSyncExternalStore(subscribeAdult, getAdultVersion);
  if (AUTH_PATHS.includes(pathname)) return <AuthPages />;

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <Spinner />
    );
  }

  // Handle authentication errors (skipped by the dev-only preview shortcut;
  // production builds cannot set devPreview to true).
  const devPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('preview');
  console.log('[zord dev] App', { devPreview, authError, isLoadingAuth, pathname, search: window.location.search });
  if (authError && !devPreview) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Suspense
      fallback={<Spinner />}
    >
      <Routes key={adultVersion}>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/anime" element={<Anime />} />
          <Route path="/anime/:id" element={<LegacyDetailRedirect type="anime" autoTab="episodes" />} />
          <Route path="/manga" element={<Manga />} />
          <Route path="/manga/:id" element={<LegacyDetailRedirect type="manga" autoTab="chapters" />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/dashboard" element={<AccountHub />} />
          <Route path="/discover" element={<Discover />} />
          <Route path="/discover/section/:mode" element={<DiscoverSectionPage />} />
          <Route path="/discover/:type/al/:id" element={<ExternalWorkDetail source="al" />} />
          <Route path="/discover/:type/md/:id" element={<ExternalWorkDetail source="md" />} />
          <Route path="/discover/:type/:id" element={<AnimeDetail />} />
          <Route path="/read/:id/:chapter" element={<AnimeDetail immersive="read" />} />
          <Route path="/watch/:id/:episode" element={<AnimeDetail immersive="watch" />} />
          <Route path="/schedule" element={<Schedule />} />
          <Route path="/activity" element={<ActivityLog />} />
          <Route path="/seasons" element={<Seasons />} />
          <Route path="/seasons/years" element={<SeasonYearPicker />} />
          <Route path="/chrono" element={<ChronoDrop />} />
          <Route path="/local" element={<Navigate to="/" replace />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/character/:id" element={<CharacterDetail />} />
          <Route path="/characters" element={<CharactersDirectory />} />
          <Route path="/movies" element={<Movies />} />
          <Route path="/movies/:id" element={<MovieDetail />} />
          <Route path="/profile" element={<AccountHub />} />
          <Route path="/latest" element={<LatestReleases />} />
          <Route path="/history" element={<History />} />
          <Route path="/search" element={<Search />} />
          <Route path="/news" element={<News />} />
          <Route path="/news/:key" element={<NewsArticle />} />
          <Route path="/news.html" element={<Navigate to="/news" replace />} />
          <Route path="/library" element={<Library />} />
          <Route path="/notifications" element={<NotificationSettings />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Navigate to="/about#contact" replace />} />
          <Route path="/terms" element={<Navigate to="/about#terms" replace />} />
          <Route path="/privacy" element={<Navigate to="/about#privacy" replace />} />
          <Route path="/help" element={<Navigate to="/about#help" replace />} />
          <Route path="/sources" element={<Navigate to="/about#sources" replace />} />
          <Route path="*" element={<PageNotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
};


// Splash is for a true cold start only. A reload/tab-restore in a session that
// already booted must never show the ring again.
const SESSION_ACTIVE_KEY = 'myzord_session_active';
const AUTH_PAGE = /^\/(login|register|forgot-password|reset-password)(\/|$)/.test(typeof window !== 'undefined' ? window.location.pathname : '');
if (AUTH_PAGE) { try { sessionStorage.setItem(SESSION_ACTIVE_KEY, '1'); } catch { /* ignore */ } }
const COLD_START = (() => {
  try {
    // The launch animation is a first-run introduction, not a reload screen.
    // A returning reader must land straight back on their page and position.
    if (sessionStorage.getItem(SESSION_ACTIVE_KEY) === '1') return false;
    if (localStorage.getItem('zord_splash_seen') === '1') return false;
    return true;
  } catch { return true; }
})();

// If the system reloaded the app shortly after it went to the background (Android
// frees WebView memory), come back silently: no launch ring, same page state.
// A real cold start is never a resume, even if the app was closed recently.
const QUICK_RESUME = (() => {
  if (COLD_START) return false;
  try {
    const t = Number(localStorage.getItem('zord_hidden_at') || 0);
    return t > 0 && Date.now() - t < 30 * 60 * 1000;
  } catch { return false; }
})();
if (typeof window !== 'undefined') {
  const mark = () => { try { localStorage.setItem('zord_hidden_at', String(Date.now())); } catch { /* storage full */ } };
  const clear = () => { try { localStorage.removeItem('zord_hidden_at'); } catch { /* ignore */ } };
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? mark() : clear()));
  window.addEventListener('pagehide', mark);
  // A visible, running app is not "resuming" — forget the mark once we are up.
  if (document.visibilityState === 'visible') setTimeout(clear, 1500);
  if (QUICK_RESUME) {
    document.documentElement.classList.add('quick-resume');
    setTimeout(() => document.documentElement.classList.remove('quick-resume'), 1200);
  }
}

function App() {
  useEffect(() => { initEcoMode(); initAutoComplete(); }, []);
  const [showSplash, setShowSplash] = useState(COLD_START && !AUTH_PAGE);
  const finishSplash = useCallback(() => {
    try {
      sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
      localStorage.setItem('zord_splash_seen', '1');
    } catch { /* ignore */ }
    setShowSplash(false);
  }, []);
  const [showWelcome, setShowWelcome] = useState(false);
  const welcomeUid = useRef('guest');
  const startPathRef = useRef(null);        // route the app opened on
  const pathRef = useRef(null);             // current route
  const welcomeCancelledRef = useRef(false);
  const showWelcomeRef = useRef(false);
  useEffect(() => { showWelcomeRef.current = showWelcome; }, [showWelcome]);

  // Any navigation closes the intro for good — it must never override it.
  const handleRouteChange = useCallback((path) => {
    if (startPathRef.current === null) {
      startPathRef.current = path;
      pathRef.current = path;
      return;
    }
    if (pathRef.current === path) return;
    pathRef.current = path;
    welcomeCancelledRef.current = true;
    if (showWelcomeRef.current) {
      localStorage.setItem(`zord_welcome_watched_${welcomeUid.current}`, '1');
      setShowWelcome(false);
    }
  }, []);

  // First-run / new-account welcome video — gated per account
  useEffect(() => {
    (async () => {
      let uid = 'guest';
      try {
        const me = await base44.auth.me();
        if (me?.id) uid = String(me.id);
        rememberAccount(me);
      } catch {}
      welcomeUid.current = uid;
      // The logo intro plays ONCE — the very first time the app is opened on
      // this device. Never again after a restart or a refresh (Settings can
      // still replay it on demand).
      try {
        // People who used the app before this change already saw the intro.
        const seenBefore = localStorage.getItem('zord_intro_off') === '1'
          || Object.keys(localStorage).some(k => k.startsWith('zord_welcome_watched_'));
        if (seenBefore) localStorage.setItem(INTRO_SEEN_KEY, '1');
      } catch { /* ignore */ }
      if (localStorage.getItem(INTRO_SEEN_KEY) === '1') return;
      setTimeout(() => {
        // If the user already moved (e.g. opened a card from Seasons), the
        // intro stays out of the way instead of interrupting them.
        if (welcomeCancelledRef.current) return;
        if (startPathRef.current !== null && pathRef.current !== startPathRef.current) return;
        // Marked as seen the moment it starts, so closing or refreshing the
        // app halfway through never brings it back.
        try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* ignore */ }
        setShowWelcome(true);
      }, 60);
    })();
  }, []);

  // ── FCM: register service worker + listen for foreground messages ──────────
  useEffect(() => {
    // Register SW for background FCM
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(() => {});
    }
    // Request notification permission silently
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    // Foreground message handler
    // Firebase messaging loads in the background, off the startup path.
    let unsubscribe;
    let disposed = false;
    const fcmTimer = setTimeout(() => {
      import('@/lib/firebase')
        .then((m) => m.subscribeForeground(handleIncomingFCMMessage))
        .then((u) => { if (disposed) u?.(); else unsubscribe = u; })
        .catch(() => {});
    }, 4000);

    // Disable native long-press context menu on ALL images (Copy/Download/Share image)
    // No native long-press menu anywhere (it offers Google Lens / Search);
    // text fields keep their normal copy/paste menu.
    const preventImgMenu = (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      // Let text fields and normal text keep the native menu. Cards handle
      // their own right-click action; only images suppress the browser menu.
      if (t.closest('input, textarea, [contenteditable="true"], .selectable')) return;
      if (t.tagName !== 'IMG') return;
      e.preventDefault();
    };
    document.addEventListener('contextmenu', preventImgMenu);

    return () => {
      disposed = true;
      clearTimeout(fcmTimer);
      if (unsubscribe) unsubscribe();
      document.removeEventListener('contextmenu', preventImgMenu);
    };
  }, []);

  // Warm caches + one-shot library refresh — deferred to idle so they never
  // compete with the first page render (keeps navigation snappy).
  useEffect(() => {
    const run = () => {
      prefetchCommon();
      // Silent next-chapter/episode cache cleanup (works that left Watching/Reading)
      try { initSilentCache(); } catch { /* storage unavailable */ }
      updateLibraryOnce().catch(() => {}).finally(() => {
        // Reminders and the weekly digest read the freshly refreshed library.
        try { scheduleAiringReminders(); } catch { /* ignore */ }
        try { maybeShowWeeklyDigest(); } catch { /* ignore */ }
      });
      setTimeout(() => { runFranchiseBackfill().catch(() => {}); }, 6000);
      checkNewsForLibrary();
      // Preload the code of the most used pages one by one while the app is
      // idle, so tapping them later opens instantly instead of downloading.
      const conn = navigator.connection;
      if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ''))) return;
      const pages = [
        () => import('./pages/AnimeDetail.jsx'), () => import('./pages/Discover'),
        () => import('./pages/LatestReleases'), () => import('./pages/News'), () => import('./pages/Library'),
        () => import('./pages/Seasons'), () => import('./pages/Schedule'),
        () => import('./pages/AccountHub'), () => import('./pages/Profile'), () => import('./pages/Settings'),
        () => import('./pages/DiscoverSectionPage'), () => import('./pages/CharacterDetail'),
        () => import('./pages/Search'), () => import('./pages/History'),
      ];
      pages.reduce((p, load) => p.then(() => new Promise((r) => setTimeout(r, 120))).then(() => load().catch(() => {})), Promise.resolve());
    };
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 2000));
    const id = idle(run, { timeout: 4000 });
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, []);

  // Older quick-added rows can be missing their genre. Classify them in the
  // background so adult rows disappear from Library/Profile without blocking
  // the first render.
  useEffect(() => {
    const cancel = scheduleLibraryClassification(1500);
    let rerunTimer = null;
    // A status tap already re-renders the page; scanning the whole library in
    // the same task made the tap feel heavy. Coalesce rapid edits instead.
    const rerun = () => {
      clearTimeout(rerunTimer);
      rerunTimer = setTimeout(() => { classifyMissingLibraryRows().catch(() => {}); }, 1200);
    };
    window.addEventListener('zord_data_changed', rerun);
    return () => {
      cancel();
      clearTimeout(rerunTimer);
      window.removeEventListener('zord_data_changed', rerun);
    };
  }, []);

  // Episode alerts: check library vs today's airing schedule after idle + every 30 min
  useEffect(() => {
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 3000));
    const id = idle(() => checkNewEpisodes().catch(() => {}), { timeout: 6000 });
    const t = setInterval(() => {
      checkNewEpisodes().catch(() => {});
      try { scheduleAiringReminders(); maybeShowWeeklyDigest(); } catch { /* ignore */ }
    }, 30 * 60 * 1000);
    // Timers are throttled while hidden: re-arm reminders when the app comes back.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      try { scheduleAiringReminders(); maybeShowWeeklyDigest(); } catch { /* ignore */ }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(t);
      if (window.cancelIdleCallback) window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, []);

  // Hide the platform-injected "Edit with Base44" preview overlay (best-effort).
  // A permanent subtree MutationObserver ran a callback for every node React
  // added anywhere in the app. A few bounded scans plus the CSS rule in
  // index.css cover the overlay without taxing every render.
  useEffect(() => {
    const RE = /^edit\s+with\s+base44$/i;
    const hide = (el) => {
      if (!el || el.nodeType !== 1) return;
      const own = (el.textContent || '').trim();
      if (RE.test(own) && el.getBoundingClientRect().width < 360) {
        el.style.setProperty('display', 'none', 'important');
      }
    };
    const scan = () => document.body?.querySelectorAll('*').forEach(hide);
    scan();
    const timers = [1000, 3000, 8000].map((ms) => setTimeout(() => {
      if (window.requestIdleCallback) window.requestIdleCallback(scan, { timeout: 1000 });
      else scan();
    }, ms));
    return () => timers.forEach(clearTimeout);
  }, []);

  // Allow manual splash test from Settings
  useEffect(() => {
    const handler = () => setShowSplash(true);
    window.addEventListener('zord_test_splash', handler);
    const playIntro = () => setShowWelcome(true);
    window.addEventListener('zord_play_intro', playIntro);
    return () => { window.removeEventListener('zord_test_splash', handler); window.removeEventListener('zord_play_intro', playIntro); };
  }, []);
  const [pinUnlocked, setPinUnlocked] = useState(() => {
    // Check if PIN is enabled; if not, skip lock
    if (!isPinEnabled()) return true;
    // Check auto-lock setting
    // PIN on => the app always locks; "never" is no longer an option
    const autolock = getPref('autolock', 'immediately');
    if (autolock === 'restart' || autolock === 'immediately' || autolock === 'never') return false;
    const lastUnlock = parseInt(localStorage.getItem('zord_last_unlock') || '0');
    const minutes = parseInt(autolock);
    if (!isNaN(minutes) && Date.now() - lastUnlock < minutes * 60 * 1000) return true;
    return false;
  });

  // Launch ring: completes once the page has fully loaded (SplashScreen caps the wait).
  const [bootReady, setBootReady] = useState(() => typeof document !== 'undefined' && document.readyState === 'complete');
  useEffect(() => {
    if (bootReady) return;
    const on = () => setBootReady(true);
    window.addEventListener('load', on, { once: true });
    return () => window.removeEventListener('load', on);
  }, [bootReady]);

  // Lock again when the app goes to the background and comes back
  // (immediately, or after the chosen number of minutes).
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (!isPinEnabled()) return;
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      if (!hiddenAt) return;
      const mode = getPref('autolock', 'immediately');
      if (mode === 'restart') return;
      const mins = parseInt(mode);
      const away = Date.now() - hiddenAt;
      if (mode === 'immediately' || mode === 'never' || (!isNaN(mins) && away >= mins * 60 * 1000)) setPinUnlocked(false);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const appearance = useAppearance();

  const handleUnlock = () => {
    localStorage.setItem('zord_last_unlock', String(Date.now()));
    setPinUnlocked(true);
  };

  const handleWelcomeEnded = () => {
    localStorage.setItem(`zord_welcome_watched_${welcomeUid.current}`, '1');
    setShowWelcome(false);
  };

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <MotionConfig reducedMotion={appearance.motion ? "user" : "always"}>
        {/* Router always mounted so pages load in background */}
        <Router>
          <ScrollMemory />
          <RouteWatcher onChange={handleRouteChange} />
          <DesktopShortcuts />
          <DesktopInputEnhancements />
          <DesktopTools />
          <StartPage />
          <div style={{ visibility: (showSplash || (!pinUnlocked && isPinEnabled())) ? 'hidden' : 'visible' }}>
            <AuthenticatedApp />
            <QuickActionsHost />
            <DesktopContextMenu />
            <MultiSelectBar />
            <FranchiseAskHost />
          </div>
        </Router>

        {/* Splash on top */}
        <AnimatePresence>
          {showSplash && <SplashScreen key="splash" ready={bootReady} onDone={finishSplash} />}
        </AnimatePresence>

        {/* PIN lock after splash */}
        {!showSplash && !pinUnlocked && isPinEnabled() && (
          <PinLock onUnlock={handleUnlock} />
        )}

        {/* First-run / new-account welcome video (after splash & PIN) */}
        {!showSplash && (!isPinEnabled() || pinUnlocked) && showWelcome && (
          <WelcomeVideo onEnded={handleWelcomeEnded} />
        )}

        {/* Update popup — shown once after a new confirmed version, before the main app */}
        {!showSplash && (!isPinEnabled() || pinUnlocked) && !showWelcome && hasUnseenVersion() && (
          <Suspense fallback={null}><UpdatePopup /></Suspense>
        )}

        <ForceUpdate />
        <GlobalErrorToast />
        <Toaster />
        </MotionConfig>
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App