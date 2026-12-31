import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang } from '@/lib/i18n';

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
 * shows a compact update screen and applies it automatically after 3 seconds.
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

  const applyUpdate = () => {
    if (busy.current) return;
    busy.current = true;
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (!/^sb-.*-auth-token$/i.test(key)) sessionStorage.removeItem(key);
      });
    } catch { /* ignore */ }
    try { sessionStorage.setItem(`zord_update_seen_${target?.build}`, '1'); } catch { /* ignore */ }
    clearCaches();
    const url = new URL(window.location.href);
    if (target?.build) url.searchParams.set('v', target.build);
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
        setTarget(v);
      } catch { /* offline — try later */ }
    };
    const first = setTimeout(check, 1000);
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

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/90 px-5 backdrop-blur-xl" dir={dir}>
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-primary/35 bg-[#08090b] shadow-[0_30px_100px_-20px_rgba(0,0,0,0.95)]">
        <div className="relative p-5">
          <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-primary/20 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl border border-primary/30 bg-primary/15">
              <RefreshCw size={19} className="animate-spin text-primary" style={{ animationDuration: '1.6s' }} />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-black text-white">
                {lang === 'en' ? 'Applying the new update' : 'جارٍ تطبيق التحديث الجديد'}
              </p>
              <p className="mt-0.5 text-[10.5px] font-bold text-white/45">
                {lang === 'en' ? 'The improved screen loads automatically' : 'يتم تحميل الواجهة المحسّنة تلقائياً'}
              </p>
            </div>
          </div>

          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <div className="h-full rounded-full bg-gradient-to-r from-primary to-primary/70 transition-[width] duration-200"
              style={{ width: `${Math.min(100, ((3 - remaining) / 3) * 100 + 8)}%` }} />
          </div>
          <div className="mt-2 flex items-center justify-between text-[9.5px] font-bold text-white/35">
            <span>{target.version ? `v${target.version}` : (lang === 'en' ? 'New build' : 'إصدار جديد')}</span>
            <span>{remaining > 0 ? `${remaining}s` : (lang === 'en' ? 'Applying…' : 'تطبيق…')}</span>
          </div>

          <button type="button" onClick={() => applyRef.current?.()}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-[11.5px] font-black text-primary-foreground active:scale-[0.99]">
            <RefreshCw size={13} /> {lang === 'en' ? 'Update now' : 'تحديث الآن'}
          </button>
        </div>
      </div>
    </div>
  );
}
