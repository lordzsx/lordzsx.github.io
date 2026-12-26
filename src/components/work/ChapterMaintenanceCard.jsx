import { useCallback, useState } from 'react';
import { Loader2, Moon, RefreshCw } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { getSection } from '@/lib/storage';
import { refreshAllChapterCounts, readComixLibraryInfo, QUIET_DAYS } from '@/lib/libraryUpdater';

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
      <div className="flex items-center gap-2">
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
        <button
          type="button"
          onClick={showQuiet}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-[10.5px] font-bold text-white/70"
        >
          <Moon size={12} />
          {t('library.chapters.quietButton', { days: QUIET_DAYS })}
        </button>
      </div>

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
