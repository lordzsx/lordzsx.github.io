import { useEffect, useRef, useState } from 'react';
import LogoLoader from '@/components/LogoLoader';
import { useLang } from '@/lib/i18n';
import { holdBootForUpdate, isBooting, isFullBoot, trackBoot } from '@/lib/boot';

/* global __APP_BUILD__ */
const CURRENT = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : 'dev';
const APPLY_AFTER = 3000;
// Never in the middle of an episode, a chapter, a call, a file on its way or a half-written text.
const isImmersivePath = () => /^\/(read|watch)\//.test(window.location.pathname)
  || !!document.querySelector('[data-zord-call], [data-zord-busy]') || (document.activeElement?.tagName === 'TEXTAREA' && !!document.activeElement.value);

async function latestBuild() {
  const res = await fetch(`/version.json?ts=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('version check failed');
  return res.json();
}

function clearCaches() {
  try {
    if (!window.caches) return;
    // Anime and manga data does not change with a build; keeping it lets the
    // updated app open on real content.
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith('zord-api')).map((k) => caches.delete(k)))).catch(() => {});
  } catch { /* ignore */ }
}

/**
 * Checks the deployed build every few seconds. When a newer build appears it
 * shows the logo screen and applies it by itself after 3 seconds; found while
 * the app is still opening, it is applied at once behind the launch screen.
 * Auth and scroll keys survive the reload; only transient session caches are
 * cleared so the new bundle is actually used.
 */
export default function ForceUpdate() {
  const { dir, lang } = useLang();
  const [target, setTarget] = useState(null);
  const [remaining, setRemaining] = useState(3);
  const busy = useRef(false);
  const applyRef = useRef(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('v')) {
      url.searchParams.delete('v');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  }, []);

  const applyUpdate = (found = target) => {
    if (busy.current) return;
    busy.current = true;
    try {
      Object.keys(sessionStorage).forEach((key) => {
        // zord_alive: a running app comes back to the page it is on.
        if (key !== 'zord_alive' && !/^sb-.*-auth-token$/i.test(key)) sessionStorage.removeItem(key);
      });
    } catch { /* ignore */ }
    try { sessionStorage.setItem(`zord_update_seen_${found?.build}`, '1'); } catch { /* ignore */ }
    clearCaches();
    const url = new URL(window.location.href);
    if (found?.build) url.searchParams.set('v', found.build);
    window.location.replace(url.toString());
  };
  applyRef.current = applyUpdate;

  useEffect(() => {
    if (CURRENT === 'dev') return undefined;
    let mounted = true;
    const check = async () => {
      if (busy.current || document.visibilityState !== 'visible' || isImmersivePath()) return;
      try {
        const v = await latestBuild();
        if (!mounted || !v?.build || v.build === CURRENT) return;
        let seen = '';
        try { seen = sessionStorage.getItem(`zord_update_seen_${v.build}`) || ''; } catch { /* ignore */ }
        if (seen) return;
        if (isFullBoot && isBooting() && holdBootForUpdate()) { applyRef.current?.(v); return; }
        setTarget(v);
      } catch { /* offline — try later */ }
    };
    if (isFullBoot) trackBoot('version', check());
    const first = isFullBoot ? 0 : setTimeout(check, 1000);
    // Also after a long absence; a quick app switch never reloads.
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 10 * 60 * 1000) check();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      mounted = false;
      clearTimeout(first);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // The update screen stays for three seconds, then applies itself. No prompt
  // to dismiss: a stale bundle is the source of the bugs this is fixing.
  useEffect(() => {
    if (!target) return undefined;
    setRemaining(3);
    const started = Date.now();
    const tick = setInterval(() => {
      setRemaining(Math.max(0, Math.ceil((APPLY_AFTER - (Date.now() - started)) / 1000)));
    }, 200);
    const apply = setTimeout(() => applyRef.current?.(), APPLY_AFTER);
    return () => { clearInterval(tick); clearTimeout(apply); };
  }, [target]);

  if (!target) return null;

  const en = lang === 'en';
  return (
    <div className="fixed inset-0 z-[400] bg-black" dir={dir}>
      <LogoLoader
        fill="box"
        percent={Math.min(100, ((3 - remaining) / 3) * 100 + 12)}
        label={en ? 'Installing the new update' : 'نثبّت التحديث الجديد'}
        note={target.version ? (en ? `Version ${target.version}` : `الإصدار ${target.version}`) : ''}
      >
        <button type="button" onClick={() => applyRef.current?.()}
          className="mt-1 h-11 rounded-xl bg-primary px-6 text-[13px] font-black text-primary-foreground active:scale-[0.98]">
          {en ? 'Update now' : 'حدّث الآن'}
        </button>
      </LogoLoader>
    </div>
  );
}
