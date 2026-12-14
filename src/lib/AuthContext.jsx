import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { base44, supabase } from '@/api/base44Client';
import { setCurrentUserEmail, clearAdultUnlock } from '@/lib/contentFilter';
import { initUserStore } from '@/lib/userStore';
import { rememberAccount } from '@/lib/accountsStore';
import { enableCloudStorage, disableCloudStorage, syncSectionFromCloud, syncFavoritesFromCloud, clearUserData } from '@/lib/storage';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);

  const checkUserAuth = useCallback(async () => {
    try {
      setIsLoadingAuth(true);
      const currentUser = await base44.auth.me();
      setUser(currentUser);
      setIsAuthenticated(true);
      setAuthError(null);
      setCurrentUserEmail(currentUser?.email || null);
      initUserStore(currentUser?.id, currentUser?.email);
      enableCloudStorage();
      Promise.all([
        syncSectionFromCloud('anime'),
        syncSectionFromCloud('manga'),
        syncFavoritesFromCloud(),
      ]).catch(() => {});
    } catch {
      setUser(null);
      setIsAuthenticated(false);
      setCurrentUserEmail(null);
      setAuthError({ type: 'auth_required', message: 'Authentication required' });
    } finally {
      setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    checkUserAuth();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') clearAdultUnlock();
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') checkUserAuth();
      if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        base44.auth.me().then((me) => rememberAccount(me)).catch(() => {});
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [checkUserAuth]);

  const logout = (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    clearAdultUnlock();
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
