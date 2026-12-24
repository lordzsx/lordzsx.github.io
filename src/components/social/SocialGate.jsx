import { lazy, Suspense, useEffect, useState } from 'react';
import { onSocial } from '@/lib/social/base';
import { useAuth } from '@/lib/AuthContext';

const SocialHost = lazy(() => import('./SocialHost'));

/** Loads the live line after the first screen is up, or at once on a social page. */
export default function SocialGate() {
  const { user, isAuthenticated } = useAuth();
  const id = isAuthenticated ? user?.id : null;
  const [ready, setReady] = useState(() => onSocial());
  useEffect(() => { if (ready) return undefined; const t = setTimeout(() => setReady(true), 2500); return () => clearTimeout(t); }, [ready]);
  if (!ready || !id) return null;
  return <Suspense fallback={null}><SocialHost key={id} userId={id} /></Suspense>;
}
