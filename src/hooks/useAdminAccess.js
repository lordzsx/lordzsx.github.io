import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { sectionsFor } from '@/lib/adminAccess';
import { loadMe } from '@/lib/siteAgents';

const NONE = { me: null, sections: [] };

/**
 * What the signed-in account may open in the admin page. Asks the database
 * again whenever `active` turns on, the account changes or the tab returns, so
 * a removed or suspended admin loses the page without reloading.
 */
export function useAdminAccess(active = true) {
  const { user } = useAuth();
  const uid = user?.id || '';
  const [state, setState] = useState({ ...NONE, uid: '', checking: true, failed: false });
  const seq = useRef(0);

  const recheck = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const me = uid ? await loadMe() : null;
      if (mine === seq.current) setState({ me, sections: sectionsFor(me), uid, checking: false, failed: false });
    } catch {
      // Keep what this same account already had; a dropped connection is not a demotion.
      if (mine === seq.current) setState((prev) => ({ ...(prev.uid === uid ? prev : NONE), uid, checking: false, failed: true }));
    }
  }, [uid]);

  useEffect(() => {
    if (!active) return undefined;
    recheck();
    const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [active, recheck]);

  // Never show one account's access to the next one, not even for a frame.
  const current = state.uid === uid ? state : { ...NONE, checking: true, failed: false };
  return { ...current, recheck };
}
