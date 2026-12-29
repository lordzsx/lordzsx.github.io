import { useCallback, useEffect, useState } from 'react';
import { BellRing, Loader2 } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { buildWatchList } from '@/lib/notifWatch';
import { refreshNextChapterCounts } from '@/lib/libraryUpdater';
import { disableInstantPush, enableInstantPush, isInstantPushOn, pushSupported } from '@/lib/webPush';

/**
 * Chapter numbers refresh on their own while the manga library is on screen;
 * the updater saves each result. Only the push opt-in is visible.
 */
export default function ChapterMaintenanceCard() {
  const { t, lang } = useLang();
  const [instant, setInstant] = useState(false);
  const [instantBusy, setInstantBusy] = useState(false);
  const [instantNote, setInstantNote] = useState('');

  useEffect(() => {
    let busy = false;
    const beat = async () => {
      if (document.visibilityState !== 'visible' || busy) return;
      busy = true;
      try { await refreshNextChapterCounts(3); } catch { /* next turn retries */ }
      busy = false;
    };
    beat();
    const timer = setInterval(beat, 60 * 1000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', beat);
    };
  }, []);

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

  if (!pushSupported()) return null;
  return (
    <div className="mb-3">
      <button type="button" onClick={toggleInstant} disabled={instantBusy}
        className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[10.5px] font-bold disabled:opacity-60 ${instant ? 'border-primary/40 bg-primary/15 text-primary' : 'border-white/10 bg-white/[0.04] text-white/70'}`}>
        {instantBusy ? <Loader2 size={12} className="animate-spin" /> : <BellRing size={12} />}
        {instant ? t('library.chapters.instantOn') : t('library.chapters.instantOff')}
      </button>
      {instantNote && <p className="mt-2 text-[10.5px] font-bold text-amber-300">{instantNote}</p>}
    </div>
  );
}
