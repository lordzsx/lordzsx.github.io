import { useEffect } from 'react';
import { refreshNextChapterCounts, syncChapterCounts } from '@/lib/libraryUpdater';
import { buildWatchList } from '@/lib/notifWatch';
import { refreshInstantWatch } from '@/lib/webPush';
import { getLang } from '@/lib/i18n';
import { isEpisodesAlertsOn } from '@/lib/episodeChecker';
import { syncAlertChoices } from '@/lib/newsNotifier';

/** Keeps chapter numbers, and the works this device is alerted about, current while the app is open. */
export default function ChapterRefresher() {
  useEffect(() => {
    let busy = false;
    const beat = async () => {
      if (document.visibilityState !== 'visible' || busy) return;
      busy = true;
      try { if (!(await syncChapterCounts())) await refreshNextChapterCounts(3); } catch { /* next turn retries */ }
      try { await refreshInstantWatch(isEpisodesAlertsOn() ? buildWatchList() : [], getLang()); } catch { /* next turn retries */ }
      try { await syncAlertChoices(); } catch { /* next turn retries */ }
      busy = false;
    };
    const first = setTimeout(beat, 8000);
    const timer = setInterval(beat, 60 * 1000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, []);
  return null;
}
