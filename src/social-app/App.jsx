import { useEffect } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { Toaster } from '@/components/ui/toaster';
import { queryClientInstance } from '@/lib/query-client';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { useAppearance } from '@/lib/appearance';
import ForceUpdate from '@/components/ForceUpdate';
import SocialHost from '@/components/social/SocialHost';
import Social from '@/pages/Social';
import SignIn from './SignIn';
import Mark from './Mark';
import brand from './brand.json';

function Inside() {
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    const go = (e) => { if (e.data?.type === 'navigate' && e.data.path?.startsWith('/')) navigate(e.data.path); };
    navigator.serviceWorker?.addEventListener('message', go);
    return () => navigator.serviceWorker?.removeEventListener('message', go);
  }, [navigate]);
  if (isLoadingAuth) return <div role="status" className="grid min-h-dvh place-items-center bg-background"><Mark size={76} className="animate-pulse" /></div>;
  if (!isAuthenticated || !user) return <SignIn />;
  return <><Social /><SocialHost key={user.id} userId={user.id} /></>;
}

/** The social network's own site. The section in My Zord shows the same pages over the same data. */
export default function App() {
  const appearance = useAppearance();
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <MotionConfig reducedMotion={appearance.motion ? 'user' : 'always'}>
          <BrowserRouter basename={`/${brand.slug}`}><Inside /></BrowserRouter>
          <ForceUpdate />
          <Toaster />
        </MotionConfig>
      </QueryClientProvider>
    </AuthProvider>
  );
}
