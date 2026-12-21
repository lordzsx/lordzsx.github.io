import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/* global __APP_BUILD__ */
const CURRENT = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : 'dev';
const CHECK_EVERY = 2 * 60 * 1000;
const isImmersivePath = () => /^\/(read|watch)\//.test(window.location.pathname);

async function latestBuild() {
  const res = await fetch(`/version.json?ts=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('version check failed');
  return res.json();
}

function clearCaches() {
  try {
    if (!window.caches) return;
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {});
  } catch { /* ignore */ }
}

/**
 * A newer build is available. This is intentionally a small, dismissible
 * toast, not a full-screen blocker: the user can finish what they are doing
 * and update when it suits them. It is shown once per version per session.
 */
export default function ForceUpdate() {
  const { t, dir } = useLang();
  const [target, setTarget] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem('zord_update_toast_dismissed') || ''; } catch { return ''; }
  });
  const busy = useRef(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('v')) {
      url.searchParams.delete('v');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  }, []);

  useEffect(() => {
    if (CURRENT === 'dev') return undefined;
    const check = async () => {
      if (busy.current || document.visibilityState !== 'visible' || isImmersivePath()) return;
      try {
        const v = await latestBuild();
        if (!v?.build || v.build === CURRENT) return;
        let seen = '';
        try { seen = sessionStorage.getItem(`zord_update_toast_${v.build}`) || ''; } catch { /* ignore */ }
        if (seen) return;
        setTarget(v);
      } catch { /* offline — try later */ }
    };
    const first = setTimeout(check, 3000);
    const timer = setInterval(check, CHECK_EVERY);
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => {
      clearTimeout(first); clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };
  }, []);

  if (!target || dismissed === target.build) return null;

  const dismiss = () => {
    setDismissed(target.build);
    try { sessionStorage.setItem(`zord_update_toast_${target.build}`, '1'); } catch { /* ignore */ }
  };

  const applyUpdate = () => {
    if (busy.current) return;
    busy.current = true;
    // Keep Supabase's persisted auth keys: clearing all of sessionStorage was
    // signing users out whenever they accepted an update.
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (!/^sb-.*-auth-token$/i.test(key)) sessionStorage.removeItem(key);
      });
    } catch { /* ignore */ }
    clearCaches();
    const url = new URL(window.location.href);
    url.searchParams.set('v', target.build);
    window.location.replace(url.toString());
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-[90] flex justify-center p-3 pointer-events-none"
      style={{ paddingBottom: 'calc(var(--safe-bottom, 0px) + 74px)' }} dir={dir}>
      <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-primary/30 bg-[#0a0a0a] p-3 shadow-2xl">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
            <RefreshCw size={16} className="text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-black text-white">{t('forceUpdate.title')}</p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/55">
              {t('forceUpdate.message', { version: target.version ? ` (${target.version})` : '' })}
            </p>
            <button onClick={applyUpdate}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-black text-white"
              style={{ background: '#dc143c' }}>
              <RefreshCw size={12} /> {t('forceUpdate.updateNow')}
            </button>
          </div>
          <button onClick={dismiss} aria-label={t('update.close')}
            className="w-7 h-7 rounded-lg text-white/40 hover:text-white flex items-center justify-center flex-shrink-0">
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
