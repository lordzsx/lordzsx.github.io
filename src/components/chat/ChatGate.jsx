import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';

const ChatHost = lazy(() => import('./ChatHost'));

/** Loads the live line after the first screen is up, or at once where it is needed. */
export default function ChatGate() {
  const { user, isAuthenticated } = useAuth();
  const { pathname, search } = useLocation();
  const id = isAuthenticated ? user?.id : null;
  const [ready, setReady] = useState(false);
  const now = ready || /^\/chat(\/|$)/.test(pathname) || /[?&]party=/.test(search);
  useEffect(() => { if (now) { setReady(true); return undefined; } const t = setTimeout(() => setReady(true), 2500); return () => clearTimeout(t); }, [now]);
  if (!now || !id) return null;
  return <Suspense fallback={null}><ChatHost key={id} userId={id} /></Suspense>;
}
