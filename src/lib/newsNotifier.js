// Notifies about news that concerns works in the user's library (or the same series).
import { getSection, addNotification } from './storage';
import { showNotificationSW } from './notificationService';

const SEEN_KEY = 'zord_news_seen';

export async function checkNewsForLibrary() {
  try {
    const r = await fetch(`/data/news.json?v=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const articles = ((await r.json())?.articles || []).filter(a => a.work?.malId && a.image_url);
    const seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || 'null') || []);
    const first = !localStorage.getItem(SEEN_KEY);       // first run: just remember what exists
    const mine = new Set(['anime', 'manga'].flatMap(sec => getSection(sec).map(i => `${sec}:${i.malId}`)));
    const franchises = new Set(['anime', 'manga'].flatMap(sec => getSection(sec).map(i => i.franchiseId).filter(Boolean)));
    void franchises;
    for (const a of articles) {
      if (seen.has(a.source_url)) continue;
      seen.add(a.source_url);
      if (first || !mine.has(`${a.work.type}:${a.work.malId}`)) continue;
      const path = `/discover/${a.work.type}/${a.work.malId}`;
      addNotification({ type: 'news', malId: String(a.work.malId), title: a.work.title, imageUrl: a.image_url, message: a.headline, path });
      if ('Notification' in window && Notification.permission === 'granted') {
        showNotificationSW(a.work.title, { body: a.headline, tag: `news_${a.source_url}`, workImage: a.image_url, data: { path } }).catch(() => {});
      }
    }
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-400)));
  } catch { /* offline */ }
}
