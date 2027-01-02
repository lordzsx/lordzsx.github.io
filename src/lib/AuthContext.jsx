import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { base44, supabase } from '@/api/base44Client';
import { setCurrentUserEmail } from '@/lib/ownerAccount';
import { initUserStore } from '@/lib/userStore';
import { rememberAccount, dropToken } from '@/lib/accountsStore';
import { enableCloudStorage, disableCloudStorage, syncSectionFromCloud, syncFavoritesFromCloud, clearUserData, applyRemoteLibraryChange } from '@/lib/storage';
import { hydrateContinueFromCloud } from '@/lib/continueStore';
import { hydrateLangFromAccount } from '@/lib/i18n';
import { hydrateMarksFromAccount } from '@/lib/readMarks';
import { hydrateRatings } from '@/lib/ratings';
import { hydratePrefsFromAccount } from '@/lib/prefs';
import { applyAppearance, getAppearance } from '@/lib/appearance';
import { readBootUser, saveBootUser } from '@/lib/bootUser';
import { isFullBoot, skipBoot, trackBoot } from '@/lib/boot';

const AuthContext = createContext();

// Development-only shortcut for visual QA. Production builds always require
// a real session; Vite replaces import.meta.env.DEV with false there.
const PREVIEW_USER = { id: 'preview', email: 'preview@zord.local', full_name: 'Preview', role: 'user' };
const isDevPreview = () => {
  try {
    return import.meta.env.DEV && new URLSearchParams(window.location.search).has('preview');
  } catch { return false; }
};

// Returning visitors: the account this device was last signed in with. The
// stores are pointed at it before any page renders, exactly as after sign-in.
function bootFromDevice() {
  if (isDevPreview()) return PREVIEW_USER;
  const saved = readBootUser();
  if (!saved) return null;
  setCurrentUserEmail(saved.email || null);
  initUserStore(saved.id, saved.email);
  enableCloudStorage();
  return saved;
}

export const AuthProvider = ({ children }) => {
  const [bootUser] = useState(bootFromDevice);
  const [user, setUser] = useState(bootUser);
  const [isAuthenticated, setIsAuthenticated] = useState(!!bootUser);
  const [isLoadingAuth, setIsLoadingAuth] = useState(!bootUser);
  const [authError, setAuthError] = useState(null);
  const authSeq = useRef(0);
  const hadUserRef = useRef(!!bootUser);
  // The account whose screens are mounted now. Re-checking that same account
  // (tab resume, token refresh) must never unmount the page being used.
  const shownIdRef = useRef(bootUser?.id || null);

  const checkUserAuth = useCallback(async () => {
    if (isDevPreview()) {
      setUser(PREVIEW_USER);
      setIsAuthenticated(true);
      setIsLoadingAuth(false);
      setAuthError(null);
      setCurrentUserEmail(PREVIEW_USER.email);
      initUserStore(PREVIEW_USER.id, PREVIEW_USER.email);
      return;
    }
    const seq = ++authSeq.current;
    const applyUser = async (currentUser) => {
      if (seq !== authSeq.current) return;
      const switched = shownIdRef.current !== currentUser?.id;
      if (switched) setIsLoadingAuth(true);
      saveBootUser(currentUser);
      setUser(currentUser);
      hadUserRef.current = true;
      setAuthError(null);
      setCurrentUserEmail(currentUser?.email || null);
      initUserStore(currentUser?.id, currentUser?.email);
      enableCloudStorage();
      // Settings must be in place before the first authenticated screen
      // mounts, otherwise /settings briefly shows device defaults. The timeout
      // keeps a slow preferences table from holding the whole app at boot.
      // An account already on screen has its settings on this device, so its
      // sync runs behind the page instead.
      const prefs = hydratePrefsFromAccount()
        .then(() => { if (seq === authSeq.current) applyAppearance(getAppearance()); })
        .catch(() => { /* use device prefs until the next sign-in */ });
      if (switched) await Promise.race([prefs, new Promise((resolve) => setTimeout(resolve, 4000))]);
      if (seq === authSeq.current) {
        shownIdRef.current = currentUser?.id || null;
        setIsAuthenticated(true);
      }
      trackBoot('library', Promise.all([
        prefs,
        syncSectionFromCloud('anime'),
        syncSectionFromCloud('manga'),
        syncFavoritesFromCloud(),
        hydrateContinueFromCloud(),
        hydrateLangFromAccount(),
        hydrateMarksFromAccount(),
        hydrateRatings(),
      ])).catch(() => {});
    };
    try {
      if (!shownIdRef.current) setIsLoadingAuth(true);
      const me = await base44.auth.me();
      if (seq !== authSeq.current) return;
      await applyUser(me);
    } catch {
      // A transient profile/network failure must not send a signed-in user
      // back to /login in a loop. If Supabase still has the session, use it.
      let session = null;
      try {
        const { data } = await supabase.auth.getSession();
        session = data?.session || null;
      } catch { /* no readable session */ }
      if (seq !== authSeq.current) return;
      if (session?.user) {
        const u = session.user;
        await applyUser({
          id: u.id,
          email: u.email,
          full_name: u.user_metadata?.full_name || '',
          profile_image: null,
          role: u.user_metadata?.role || 'user',
          created_date: u.created_at,
        });
      } else if (typeof navigator !== 'undefined' && navigator.onLine === false && hadUserRef.current) {
        // Offline resume: keep the last signed-in UI instead of bouncing to
        // /login because a network call could not run.
        skipBoot('library');
        setAuthError(null);
      } else {
        shownIdRef.current = null;
        saveBootUser(null);
        setUser(null);
        setIsAuthenticated(false);
        setCurrentUserEmail(null);
        initUserStore(null, null);
        setAuthError({ type: 'auth_required', message: 'Authentication required' });
      }
    } finally {
      if (seq === authSeq.current) setIsLoadingAuth(false);
    }
  }, []);

  // Realtime + focus sync: a status changed on another device/tab should show
  // here immediately, and returning to the tab should never leave stale rows.
  useEffect(() => {
    if (!user?.id) return undefined;
    let channel = null;
    try {
      channel = supabase.channel(`zord-library-${user.id}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'user_library',
          filter: `user_id=eq.${user.id}`,
        }, applyRemoteLibraryChange)
        .subscribe();
    } catch { channel = null; }

    let lastSync = Date.now();
    const sync = () => {
      const now = Date.now();
      if (now - lastSync < 15000) return;
      lastSync = now;
      syncSectionFromCloud('anime');
      syncSectionFromCloud('manga');
      syncFavoritesFromCloud();
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') sync(); };
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVisibility);
      if (channel) supabase.removeChannel(channel);
    };
  }, [user?.id]);

  useEffect(() => {
    // A link or a reload opens on the account kept on this device at once; only
    // a full opening waits for the server's word.
    if (!isFullBoot && shownIdRef.current) skipBoot('account');
    trackBoot('account', checkUserAuth());
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      // Supabase can emit SIGNED_OUT while a token refresh is racing a
      // resume. Re-read the persisted session once before treating it as a
      // real sign-out, so a transient network failure never kicks the user
      // out of the reader/player.
      if (event === 'SIGNED_OUT') {
        setTimeout(async () => {
          // Token refresh and resume can race; retry the persisted session a
          // few times before treating this as a real sign-out.
          for (let attempt = 0; attempt < 3; attempt += 1) {
            try {
              const { data } = await supabase.auth.getSession();
              if (data.session?.user) { checkUserAuth(); return; }
            } catch {
              // Offline: keep the current UI until the next online check.
              if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
            }
            await new Promise((r) => setTimeout(r, 400));
          }
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
          checkUserAuth();
        }, 500);
        return;
      }
      // Supabase holds its auth lock while dispatching this callback. Calling
      // getSession()/me() synchronously from here can deadlock sign-in on some
      // browsers, so let the event finish before touching the auth client.
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        setTimeout(() => checkUserAuth(), 0);
      }
      if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        setTimeout(() => { base44.auth.me().then((me) => rememberAccount(me)).catch(() => {}); }, 0);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [checkUserAuth]);

  // Returning to the tab should silently keep the session fresh. This never
  // signs the user out on failure; it only refreshes a still-valid token.
  useEffect(() => {
    let last = 0;
    const onVisible = async () => {
      if (document.visibilityState !== 'visible' || !user?.id) return;
      if (Date.now() - last < 60000) return;
      last = Date.now();
      try {
        const { data } = await supabase.auth.refreshSession();
        if (data?.session) checkUserAuth();
      } catch { /* offline or transient: leave the session untouched */ }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, [user?.id, checkUserAuth]);

  const logout = (shouldRedirect = true) => {
    if (user?.email) dropToken(user.email);
    shownIdRef.current = null;
    saveBootUser(null);
    setUser(null);
    setIsAuthenticated(false);
    disableCloudStorage();
    clearUserData();
    base44.auth.logout(shouldRedirect ? '/login' : undefined);
  };

  const navigateToLogin = () => base44.auth.redirectToLogin(window.location.pathname + window.location.search);

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError,
      appPublicSettings: null,
      logout,
      navigateToLogin,
      checkAppState: checkUserAuth,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
