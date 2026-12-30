import { useEffect } from 'react';
import { refreshNextChapterCounts } from '@/lib/libraryUpdater';

/** Keeps chapter numbers current while the app is open: a few manga each minute. */
export default function ChapterRefresher() {
  useEffect(() => {
    let busy = false;
    const beat = async () => {
      if (document.visibilityState !== 'visible' || busy) return;
      busy = true;
      try { await refreshNextChapterCounts(3); } catch { /* next turn retries */ }
      busy = false;
    };
    const first = setTimeout(beat, 8000);
    const timer = setInterval(beat, 60 * 1000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, []);
  return null;
}
