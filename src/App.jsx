import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { Navigate, Route, Routes, matchPath, useLocation, useNavigate, useParams } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import { MotionConfig } from 'framer-motion';
import { useAppearance, getAppearance } from '@/lib/appearance';
import { getPref } from '@/lib/prefs';
import { initEcoMode } from './lib/ecoMode';
import { initAutoComplete } from './lib/autoComplete';
import PinLock, { isPinEnabled } from './components/PinLock';
import { useState, useEffect, useRef, lazy, Suspense, useCallback, useSyncExternalStore } from 'react';
import { handleIncomingFCMMessage } from '@/lib/fcmNotifications';
import { prefetchCommon } from '@/lib/prefetch';
import { checkNewEpisodes } from '@/lib/episodeChecker';
import Layout from './components/Layout';
import PageTurnRouter from './components/PageTurnRouter';
import ScrollMemory from './components/ScrollMemory';
import WelcomeVideo from './components/WelcomeVideo';
import { APP_VERSION as CURRENT_VERSION } from './lib/releaseNotes';
// The changelog popup (and the changelog data) download only when this version is unseen.
const UpdatePopup = lazy(() => import('./components/UpdatePopup'));
const hasUnseenVersion = () => { try { return localStorage.getItem('zord_seen_version') !== CURRENT_VERSION; } catch { return false; } };
import ForceUpdate from './components/ForceUpdate';
import ChapterRefresher from './components/ChapterRefresher';
import QuickActionsHost from './components/QuickActionsHost';
import RatingHost from './components/rating/RatingHost';
import GlobalErrorToast from './components/diagnostics/GlobalErrorToast';
import OfflineBar from './components/OfflineBar';
import MultiSelectBar from './components/MultiSelectBar';
import SelectionGestures from './components/SelectionGestures';
import DesktopShortcuts from './components/DesktopShortcuts';
import DesktopContextMenu from './components/DesktopContextMenu';
import DesktopInputEnhancements from './components/DesktopInputEnhancements';
import DesktopTools from './components/DesktopTools';
import ChatGate from './components/chat/ChatGate';
import { oldAddress } from './lib/chat/base';
import FranchiseAskHost from './components/work/FranchiseAskHost';
import TalkHost from './components/talk/TalkHost';
import { runFranchiseBackfill } from './lib/franchiseSync';
import { updateLibraryOnce } from './lib/libraryUpdater';
import { watchPremieres } from './lib/premiereWatch';
import { scheduleAiringReminders } from './lib/airingReminders';
import { maybeShowWeeklyDigest } from './lib/weeklyDigest';
import { keepRecap } from './lib/recap';
import { checkNewsForLibrary } from './lib/newsNotifier';
import { isBootPath } from './lib/bootPath';
import { isColdStartEntry } from './lib/lastRoute';
import { afterBoot, endBoot, isColdBoot, isFullBoot, skipBoot, trackBoot } from './lib/boot';
import LogoLoader from './components/LogoLoader';
import { classifyMissingLibraryRows, scheduleLibraryClassification } from './lib/libraryClassifier';
import { initSilentCache } from './lib/media/silentCache';
import { base44 } from '@/api/base44Client';
import { rememberAccount } from '@/lib/accountsStore';
import Home from './pages/Home';
import { applySeo, seoFor } from './lib/seo';
import { pages, preloadAllPages, preloadFirstPages, installIntentPreload } from './lib/routePages';

// Every other page is code-split and downloaded ahead of the tap; see
// lib/routePages.js.
const {
  Anime, Manga, Discover, DiscoverSectionPage, AnimeDetail, ExternalWorkDetail, Favorites, Schedule,
  ActivityLog, Seasons, SeasonYearPicker, ChronoDrop, CharacterDetail, CharactersDirectory, Movies,
  MovieDetail, AccountHub, LatestReleases, History, Search, News, NewsArticle, WeeklyDigest, Recap, Rating, ImportList, Library, Settings,
  NotificationSettings, Admin, About, TranslateTeam, Chat,
} = pages;
const loadGuestPage = () => import('./components/GuestPage');
const loadLogin = () => import('./pages/Login');
const GuestPage = lazy(loadGuestPage);
const Login = lazy(loadLogin);
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

// Set once the logo intro has played on this device.
const INTRO_SEEN_KEY = 'zord_intro_seen';

const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

function AuthPages() {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const { pathname } = useLocation();
  const devPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('preview');
  if (devPreview) {
    const dest = new URLSearchParams(window.location.search).get('from_url') || '/';
    return <Navigate to={dest} replace />;
  }
  if (isLoadingAuth) return <LogoLoader />;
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
    <Suspense fallback={<LogoLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
      </Routes>
    </Suspense>
  );
}

const START_PATHS = { news: '/news', discover: '/discover', library: '/library', latest: '/latest', seasons: '/seasons' };

// The app opens on Home, or on the page chosen in Settings. Links and alerts
// keep their own destination, and an app that was only left never comes here:
// its page is still mounted.
function StartPage() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (!isColdBoot || !isColdStartEntry(pathname, search)) return;
    const start = START_PATHS[getAppearance().startPage];
    if (!start) return;
    skipBoot('featured', 'episodes'); // Home's own rows
    navigate(start, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function RouteWatcher({ onChange }) {
  const { pathname } = useLocation();
  useEffect(() => { applySeo(pathname); onChange(pathname); }, [pathname, onChange]);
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

/** Notifications sent by the server still name the old section. */
function OldSocialAddress() {
  const { pathname, search } = useLocation();
  return <Navigate to={oldAddress(pathname, search)} replace />;
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();
  const { pathname } = useLocation();
  const onAuthPage = AUTH_PATHS.includes(pathname);
  // Nobody is signed in: there is no account to prepare, only this page's code.
  const guest = onAuthPage || (!isLoadingAuth && !!authError);
  useEffect(() => {
    if (guest) (onAuthPage || !seoFor(pathname) ? loadLogin() : loadGuestPage()).catch(() => {}).finally(endBoot);
  }, [guest]); // eslint-disable-line react-hooks/exhaustive-deps
  if (onAuthPage) return <AuthPages />;

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <LogoLoader />
    );
  }

  // Handle authentication errors (skipped by the dev-only preview shortcut;
  // production builds cannot set devPreview to true).
  const devPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('preview');
  if (authError && !devPreview) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Public pages keep their address and offer sign-in there, so search
      // engines can read them. Everything else goes to the login page.
      const page = seoFor(pathname);
      if (page) return <Suspense fallback={<LogoLoader />}><GuestPage page={page} /></Suspense>;
      // A news link from an alert or a channel opens the article itself.
      if (matchPath('/news/:key', pathname)) {
        return <Suspense fallback={<LogoLoader />}><Routes><Route path="/news/:key" element={<NewsArticle />} /></Routes></Suspense>;
      }
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Suspense
      fallback={<LogoLoader />}
    >
      <Routes>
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
          <Route path="/achievements" element={<AccountHub />} />
          <Route path="/latest" element={<LatestReleases />} />
          <Route path="/history" element={<History />} />
          <Route path="/search" element={<Search />} />
          <Route path="/news" element={<News />} />
          <Route path="/news/:key" element={<NewsArticle />} />
          <Route path="/news.html" element={<Navigate to="/news" replace />} />
          <Route path="/week" element={<WeeklyDigest />} />
          <Route path="/recap" element={<Recap />} />
          <Route path="/ratings" element={<Rating />} />
          <Route path="/import" element={<ImportList />} />
          <Route path="/library" element={<Library />} />
          <Route path="/notifications" element={<NotificationSettings />} />
          <Route path="/translate" element={<TranslateTeam />} />
          <Route path="/chat/*" element={<Chat />} />
          <Route path="/social/*" element={<OldSocialAddress />} />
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


function App() {
  useEffect(() => {
    initEcoMode();
    initAutoComplete();
  }, []);
  useEffect(() => {
    const stop = installIntentPreload();
    // Right after the first screen has painted, not when the browser is idle:
    // a slow phone may stay busy for seconds and the first tap comes sooner.
    // A full opening does it behind the logo, so the first taps wait for nothing.
    if (isFullBoot) trackBoot('pages', preloadFirstPages());
    const timer = setTimeout(preloadAllPages, 250);
    return () => { clearTimeout(timer); stop(); };
  }, []);
  // Windows that open by themselves wait until the page can be seen.
  const [opened, setOpened] = useState(false);
  useEffect(() => afterBoot(() => setOpened(true)), []);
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
      afterBoot(() => {
        // If the user already moved (e.g. opened a card from Seasons), the
        // intro stays out of the way instead of interrupting them.
        if (welcomeCancelledRef.current) return;
        if (startPathRef.current !== null && pathRef.current !== startPathRef.current) return;
        // Marked as seen the moment it starts, so closing or refreshing the
        // app halfway through never brings it back.
        try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* ignore */ }
        setShowWelcome(true);
      });
    })();
  }, []);

  // ── FCM: listen for foreground messages ──────────
  useEffect(() => {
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
        maybeShowWeeklyDigest();
      });
      setTimeout(() => { runFranchiseBackfill().catch(() => {}); }, 6000);
      checkNewsForLibrary();
      // After the account's marks have arrived.
      setTimeout(() => { keepRecap().catch(() => {}); }, 20000);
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

  // Works in «قريباً» move to watch/read later the moment they come out.
  useEffect(() => watchPremieres(), []);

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

  useEffect(() => {
    const playIntro = () => setShowWelcome(true);
    window.addEventListener('zord_play_intro', playIntro);
    return () => window.removeEventListener('zord_play_intro', playIntro);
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
        <PageTurnRouter>
          <ScrollMemory />
          <RouteWatcher onChange={handleRouteChange} />
          <DesktopShortcuts />
          <DesktopInputEnhancements />
          <DesktopTools />
          <StartPage />
          <div style={{ visibility: (!pinUnlocked && isPinEnabled()) ? 'hidden' : 'visible' }}>
            <AuthenticatedApp />
            <QuickActionsHost />
            <RatingHost />
            <DesktopContextMenu />
            <MultiSelectBar />
            <SelectionGestures />
            <FranchiseAskHost />
            <TalkHost />
            <ChatGate />
          </div>
        </PageTurnRouter>

        {/* PIN lock after splash */}
        {!pinUnlocked && isPinEnabled() && (
          <PinLock onUnlock={handleUnlock} />
        )}

        {/* First-run / new-account welcome video (after splash & PIN) */}
        {(!isPinEnabled() || pinUnlocked) && showWelcome && (
          <WelcomeVideo onEnded={handleWelcomeEnded} />
        )}

        {/* Update popup — shown once after a new confirmed version, before the main app */}
        {(!isPinEnabled() || pinUnlocked) && !showWelcome && opened && hasUnseenVersion() && (
          <Suspense fallback={null}><UpdatePopup /></Suspense>
        )}

        <ForceUpdate />
        <ChapterRefresher />
        <GlobalErrorToast />
        <OfflineBar />
        <Toaster />
        </MotionConfig>
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App