import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, Clock, Loader2, Moon, RefreshCw } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { getSection } from '@/lib/storage';
import { buildWatchList } from '@/lib/notifWatch';
import { refreshAllChapterCounts, refreshNextChapterCounts, readComixLibraryInfo, QUIET_DAYS } from '@/lib/libraryUpdater';
import { disableInstantPush, enableInstantPush, isInstantPushOn, pushSupported } from '@/lib/webPush';

const DAY = 24 * 60 * 60 * 1000;

/**
 * The manual half of the chapter refresh: check every manga now instead of
 * waiting for the six-per-open background pass, and list the works whose last
 * chapter is old enough to look abandoned.
 */
export default function ChapterMaintenanceCard() {
  const { t, lang } = useLang();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [quiet, setQuiet] = useState(null);
  const [watch, setWatch] = useState(false);
  const [watchTicks, setWatchTicks] = useState(0);
  const [instant, setInstant] = useState(false);
  const [instantBusy, setInstantBusy] = useState(false);
  const [instantNote, setInstantNote] = useState('');
  const busyRef = useRef(false);

  // A minute at a time, three works a turn, while this page is on screen. The
  // whole library comes round without ever bursting it.
  useEffect(() => {
    if (!watch) return undefined;
    const beat = async () => {
      if (document.visibilityState !== 'visible' || busyRef.current) return;
      busyRef.current = true;
      try {
        await refreshNextChapterCounts(3);
        setWatchTicks((n) => n + 1);
      } catch {
        // A failed turn must not stop the loop.
      } finally {
        busyRef.current = false;
      }
    };
    const timer = setInterval(beat, 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') beat(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [watch]);

  useEffect(() => {
    let on = true;
    isInstantPushOn().then((value) => { if (on) setInstant(value); }).catch(() => {});
    return () => { on = false; };
  }, []);

  const toggleInstant = useCallback(async () => {
    setInstantBusy(true);
    setInstantNote('');
    try {
      if (instant) {
        await disableInstantPush();
        setInstant(false);
      } else {
        await enableInstantPush(buildWatchList(), lang);
        setInstant(true);
      }
    } catch (error) {
      const code = error?.message || '';
      setInstantNote(
        code === 'denied' ? t('library.chapters.instantDenied')
          : code === 'not-configured' ? t('library.chapters.instantNotReady')
            : t('library.chapters.instantFailed'),
      );
    } finally {
      setInstantBusy(false);
    }
  }, [instant, lang, t]);

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    setProgress({ done: 0, total: getSection('manga').length, raised: 0 });
    try {
      const out = await refreshAllChapterCounts({ onProgress: setProgress });
      setResult(out);
      setQuiet(null);
    } catch {
      setResult({ total: 0, raised: 0, failed: true });
    } finally {
      setRunning(false);
      setProgress(null);
    }
  }, []);

  const showQuiet = useCallback(() => {
    if (quiet) { setQuiet(null); return; }
    const info = readComixLibraryInfo();
    const now = Date.now();
    const list = getSection('manga')
      .map((item) => ({ item, releasedAt: info.get(item.id)?.releasedAt || null }))
      .filter(({ releasedAt }) => releasedAt && now - releasedAt > QUIET_DAYS * DAY)
      .map(({ item, releasedAt }) => ({ id: item.id, title: item.title, days: Math.floor((now - releasedAt) / DAY) }))
      .sort((a, b) => b.days - a.days)
      .slice(0, 12);
    setQuiet(list);
  }, [quiet]);

  return (
    <div className="mb-4 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-[11.5px] font-black text-primary-foreground active:scale-[0.99] disabled:opacity-60"
        >
          {running ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          {running && progress
            ? t('library.chapters.refreshing', { done: progress.done, total: progress.total })
            : t('library.chapters.refreshNow')}
        </button>
        {pushSupported() && (
          <button
            type="button"
            onClick={toggleInstant}
            disabled={instantBusy}
            className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[10.5px] font-bold disabled:opacity-60 ${
              instant
                ? 'border-primary/40 bg-primary/15 text-primary'
                : 'border-white/10 bg-white/[0.04] text-white/70'
            }`}
          >
            {instantBusy ? <Loader2 size={12} className="animate-spin" /> : <BellRing size={12} />}
            {instant ? t('library.chapters.instantOn') : t('library.chapters.instantOff')}
          </button>
        )}
        <button
          type="button"
          onClick={() => setWatch((v) => !v)}
          className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[10.5px] font-bold ${
            watch
              ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
              : 'border-white/10 bg-white/[0.04] text-white/70'
          }`}
        >
          <Clock size={12} />
          {watch ? t('library.chapters.watchOn', { n: watchTicks }) : t('library.chapters.watchOff')}
        </button>
        <button
          type="button"
          onClick={showQuiet}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-[10.5px] font-bold text-white/70"
        >
          <Moon size={12} />
          {t('library.chapters.quietButton', { days: QUIET_DAYS })}
        </button>
      </div>

      {instantNote && (
        <p className="mt-2 text-[10.5px] font-bold text-amber-300">{instantNote}</p>
      )}

      {result && (
        <p className={`mt-2 text-[10.5px] font-bold ${result.failed ? 'text-red-300' : 'text-emerald-300'}`}>
          {result.failed
            ? t('library.chapters.refreshFailed')
            : t('library.chapters.refreshDone', { raised: result.raised, total: result.total })}
        </p>
      )}

      {quiet && (
        <div className="mt-2 rounded-xl border border-white/[0.07] bg-[#121212] p-2.5">
          {quiet.length ? (
            <>
              <p className="mb-1.5 text-[10px] font-black text-white/45">{t('library.chapters.quietTitle', { days: QUIET_DAYS })}</p>
              <ul className="space-y-1">
                {quiet.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="min-w-0 truncate text-white/70" dir="auto">{row.title}</span>
                    <span className="shrink-0 font-bold tabular-nums text-white/35">
                      {t('library.chapters.quietDays', { n: row.days })}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-[10.5px] text-white/45">{t('library.chapters.quietEmpty')}</p>
          )}
        </div>
      )}

      {!result && !quiet && (
        <p className="mt-2 text-[10px] leading-relaxed text-white/35">
          {lang === 'en'
            ? 'Reads the newest chapter of each manga from Comix and raises the number when it moved.'
            : 'يقرأ آخر فصل لكل عمل من Comix ويرفع الرقم عندما يتغيّر.'}
        </p>
      )}
    </div>
  );
}
