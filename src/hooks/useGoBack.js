import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

/** One step back in the app, or Home when nothing in the app came before. */
export function useGoBack() {
  const navigate = useNavigate();
  return useCallback(() => {
    let steps = 0;
    // React Router keeps its own index; history.length alone is unreliable
    // when the app was opened directly on a deep link.
    try { steps = window.history.state?.idx ?? 0; } catch { /* opened here */ }
    if (steps > 0) navigate(-1);
    else navigate('/', { replace: true });
  }, [navigate]);
}
