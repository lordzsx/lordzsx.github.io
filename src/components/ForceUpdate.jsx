import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Download, Save, RotateCcw, CheckCircle2 } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/* global __APP_BUILD__ */
const CURRENT = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : 'dev';
const CHECK_EVERY = 2 * 60 * 1000;
const WAIT_SECONDS = 6;
const isImmersivePath = () => /^\/(read|watch)\//.test(window.location.pathname);

async function latestBuild() {
  const res = await fetch(`/version.json?ts=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('version check failed');
  return res.json();
}

async function applyUpdate(build) {
  // remember the attempt so a stale server copy can't trap users in a reload loop
  try {
    const tries = JSON.parse(sessionStorage.getItem('zord_update_try') || '{}');
    tries[build] = (tries[build] || 0) + 1;
    sessionStorage.setItem('zord_update_try', JSON.stringify(tries));
  } catch { /* ignore */ }
  try {
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch { /* ignore */ }
  try {
    // cached API answers may describe the old build's data shapes
    Object.keys(sessionStorage).forEach((k) => sessionStorage.removeItem(k));
  } catch { /* ignore */ }
  const url = new URL(window.location.href);
  url.searchParams.set('v', build);
  window.location.replace(url.toString());
}

function updateSteps(t) {
  return [
    { icon: Download, text: t('forceUpdate.step.downloading') },
    { icon: Save, text: t('forceUpdate.step.saving') },
    { icon: RotateCcw, text: t('forceUpdate.step.restarting') },
  ];
}

// Arabic has distinct singular/dual/plural forms for "seconds" -- pick the
// matching display string instead of a single {n} interpolation.
function secondsLeftLabel(n, t) {
  if (n === 1) return t('forceUpdate.seconds.one');
  if (n === 2) return t('forceUpdate.seconds.two');
  return t('forceUpdate.seconds.many', { n });
}

/**
 * Mandatory update: as soon as a newer build is published, every open copy of
 * the app shows this screen, counts down and reloads onto the new build.
 */
export default function ForceUpdate() {
  const { t, dir } = useLang();
  const STEPS = updateSteps(t);
  const [target, setTarget] = useState(null);
  const [left, setLeft] = useState(WAIT_SECONDS);
  const busy = useRef(false);

  // drop the ?v= cache-buster after an update reload
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('v')) {
      url.searchParams.delete('v');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  }, []);

  useEffect(() => {
    if (CURRENT === 'dev') return;
    const check = async () => {
      if (busy.current || document.visibilityState !== 'visible') return;
      // Never replace the page under an active reader/player: a resume or a
      // tap must not turn into an update reload that loses the place.
      if (isImmersivePath()) return;
      try {
        const v = await latestBuild();
        if (v?.build && v.build !== CURRENT) {
          let tried = 0;
          try { tried = JSON.parse(sessionStorage.getItem('zord_update_try') || '{}')[v.build] || 0; } catch { /* ignore */ }
          if (tried >= 2) return; // already reloaded twice for this build: stop, try again next session
          setTarget(v);
        }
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

  useEffect(() => {
    if (!target) return;
    if (isImmersivePath()) { setTarget(null); setLeft(WAIT_SECONDS); return; }
    busy.current = true;
    if (left <= 0) { applyUpdate(target.build); return; }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [target, left]);

  if (!target) return null;
  const done = WAIT_SECONDS - left;
  const stepNow = Math.min(STEPS.length - 1, Math.floor((done / WAIT_SECONDS) * STEPS.length));

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-5" style={{ background: 'rgba(0,0,0,0.92)', backdropFilter: 'blur(10px)' }} dir={dir}>
      <div className="w-full max-w-sm rounded-3xl border p-6 text-center" style={{ background: '#0a0a0a', borderColor: 'rgba(220,20,60,0.35)' }}>
        <img decoding="async" src="/my-zord-logo.jpg" alt="" className="mx-auto mb-4 h-20 w-20 rounded-2xl" style={{ boxShadow: '0 0 30px rgba(220,20,60,0.4)' }} />
        <h2 className="text-lg font-black text-white">{t('forceUpdate.title')}</h2>
        <p className="mt-1 text-xs text-white/60">
          {t('forceUpdate.message', { version: target.version ? ` (${target.version})` : '' })}
        </p>
        <div className="mt-5 space-y-2 text-right">
          {STEPS.map((s, i) => {
            const Icon = i < stepNow ? CheckCircle2 : s.icon;
            return (
              <div key={i} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${i <= stepNow ? 'bg-white/5 text-white' : 'text-white/35'}`}>
                <Icon size={16} className={i < stepNow ? 'text-green-400' : i === stepNow ? 'text-red-500 animate-pulse' : ''} />
                <span>{i + 1}. {s.text}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${(done / WAIT_SECONDS) * 100}%`, background: 'linear-gradient(90deg,#ff5a2a,#dc143c)' }} />
        </div>
        <p className="mt-3 text-xs text-white/60">{t('forceUpdate.estimatedTime')} <b className="text-white">{secondsLeftLabel(Math.max(left, 0), t)}</b> — {t('forceUpdate.thenRestarts')}</p>
        <button onClick={() => applyUpdate(target.build)} className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white" style={{ background: '#dc143c' }}>
          <RefreshCw size={14} /> {t('forceUpdate.updateNow')}
        </button>
      </div>
    </div>
  );
}
