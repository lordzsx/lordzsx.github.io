import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { reportError } from '@/lib/errorMonitor';
import { useOnline } from '@/lib/online';
import ErrorDetails from './diagnostics/ErrorDetails';

// Retry attempts are shared across mounts of the same error surface: many
// parents unmount their error card while a retry is loading, then mount it
// again if the retry failed. Keeping the counter here prevents an endless
// mount → auto-retry → remount loop while still allowing a later visit to
// retry from scratch.
const attempts = new Map();
const RESET_AFTER = 60_000;

function recordFor(id) {
  const now = Date.now();
  const old = attempts.get(id);
  if (!old || now - old.updated > RESET_AFTER) {
    const fresh = { count: 0, running: false, failed: false, updated: now, error: '' };
    attempts.set(id, fresh);
    return fresh;
  }
  return old;
}

/**
 * A retry surface that runs itself. While it is working the retry button is
 * replaced by a loader. After the configured attempts fail, the real reason
 * is shown instead of silently offering the same button forever.
 * Without a connection it spends no attempts: it waits and starts over by
 * itself when the network returns.
 */
export default function AutoRetry({
  id,
  onRetry,
  reason,
  maxAttempts = 3,
  delay = 900,
  pending = false,
  compact = false,
  className = '',
}) {
  const { t } = useLang();
  const [phase, setPhase] = useState('running');
  const [detail, setDetail] = useState('');
  const [failure, setFailure] = useState(null);
  const [attempt, setAttempt] = useState(1);
  const reportedRef = useRef(false);
  const [tick, setTick] = useState(0);
  const retryRef = useRef(onRetry);
  retryRef.current = onRetry;
  const online = useOnline();

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    let unknown = false;
    const rec = recordFor(id);
    if (rec.resetTimer) { clearTimeout(rec.resetTimer); rec.resetTimer = null; }

    if (!online) {
      Object.assign(rec, { count: 0, failed: false, error: '' });
      setPhase('offline');
      return undefined;
    }

    if (pending) {
      setPhase('running');
      timer = setTimeout(() => { if (!cancelled) setTick((n) => n + 1); }, 500);
      return () => { cancelled = true; clearTimeout(timer); };
    }

    if (rec.failed) {
      setPhase('failed');
      setDetail(rec.error || '');
      setAttempt(rec.count);
      return undefined;
    }

    if (rec.running) {
      setPhase('running');
      setAttempt(rec.count || 1);
      // The previous mount started the request; poll until it settles.
      timer = setTimeout(() => { if (!cancelled) setTick((n) => n + 1); }, 900);
      return () => { cancelled = true; clearTimeout(timer); };
    }

    rec.count += 1;
    rec.running = true;
    rec.updated = Date.now();
    attempts.set(id, rec);
    setAttempt(rec.count);
    setPhase('running');

    (async () => {
      let failure = null;
      let result;
      try {
        result = await retryRef.current?.();
        if (result === false) throw new Error(t('autoRetry.retryReturnedFalse'));
      } catch (e) {
        failure = e;
        setFailure(e);
      }

      rec.running = false;
      rec.updated = Date.now();
      if (failure) {
        rec.error = String(failure?.message || failure || '');
        if (rec.count >= maxAttempts) rec.failed = true;
      } else if (result === true) {
        rec.count = 0;
        rec.failed = false;
        rec.error = '';
      } else {
        // A synchronous retry (setState + refetch) cannot report success
        // directly. Keep the count across the loading remount and only reset
        // it after the error surface has stayed gone for a few seconds.
        unknown = true;
        if (rec.count >= maxAttempts) rec.failed = true;
      }
      attempts.set(id, rec);

      if (cancelled) return;
      if (failure) {
        if (rec.failed) {
          setDetail(rec.error);
          setPhase('failed');
          if (!reportedRef.current) {
            reportedRef.current = true;
            reportError({
              error: failure,
              details: rec.error,
              source: 'AutoRetry',
              notify: false,
              severity: 'warning',
              context: { surface: id, reason, attempts: rec.count },
            }).catch(() => {});
          }
        } else {
          setPhase('waiting');
          timer = setTimeout(() => { if (!cancelled) setTick((n) => n + 1); }, delay);
        }
      } else if (unknown) {
        if (rec.failed) {
          setDetail(rec.error);
          setPhase('failed');
        } else {
          setPhase('waiting');
          timer = setTimeout(() => { if (!cancelled) setTick((n) => n + 1); }, delay);
        }
      } else {
        setPhase('success');
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (unknown && !rec.running) {
        rec.resetTimer = setTimeout(() => {
          rec.count = 0;
          rec.failed = false;
          rec.error = '';
        }, 30_000);
      }
    };
  }, [id, tick, maxAttempts, delay, pending, online, t]);

  const manualRetry = () => {
    const rec = recordFor(id);
    rec.count = 0;
    rec.failed = false;
    rec.running = false;
    rec.error = '';
    rec.updated = Date.now();
    attempts.set(id, rec);
    setDetail('');
    setFailure(null);
    reportedRef.current = false;
    setPhase('running');
    setTick((n) => n + 1);
  };

  if (phase === 'success') return null;

  if (!online || phase === 'offline') {
    return (
      <p role="status" className={`flex items-center gap-2 ${compact ? 'text-[11.5px]' : 'text-[12.5px]'} font-bold leading-relaxed text-white/75 ${className}`}>
        <WifiOff size={compact ? 14 : 16} className="shrink-0 text-amber-400" />
        <span>{t('autoRetry.offline')}</span>
      </p>
    );
  }

  if (phase === 'running' || phase === 'waiting') {
    return (
      <div className={`flex items-center gap-2 ${compact ? 'text-[10.5px]' : 'text-[11px]'} font-bold text-white/60 ${className}`}>
        <Loader2 size={compact ? 13 : 15} className="animate-spin shrink-0" style={{ color: 'rgb(var(--neon-rgb))' }} />
        <span>{t('autoRetry.retrying', { n: attempt })}</span>
      </div>
    );
  }

  return (
    <div className={`${compact ? 'text-[10.5px]' : 'text-[11px]'} text-white/65 ${className}`}>
      <div className="flex items-start gap-2">
        <AlertTriangle size={compact ? 13 : 15} className="shrink-0 text-amber-400 mt-0.5" />
        <div className="min-w-0">
          <p className="font-bold text-white/80">{t('autoRetry.failed')}</p>
          <p className="mt-0.5 leading-relaxed text-white/45">{reason || t('autoRetry.reasonGeneric')}</p>
          {detail && detail !== reason && <p className="mt-0.5 leading-relaxed text-white/30 break-words">{detail}</p>}
        </div>
      </div>
      <button type="button" onClick={manualRetry}
        className="mt-2 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-white/[0.07] border border-white/10 text-[10.5px] font-bold text-white/70 active:scale-95 transition-transform">
        <RefreshCw size={11} /> {t('autoRetry.manual')}
      </button>
      <ErrorDetails
        error={failure}
        details={detail || reason}
        context={{ surface: id, reason, attempts: attempt }}
        compact
        className="mt-2"
      />
    </div>
  );
}
