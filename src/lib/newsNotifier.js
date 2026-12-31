// News and episode alerts on this device: hands the reader's choices and library to
// newsAlerts.js, and puts what it finds in the bell and on the phone.
import { getSection, addNotification } from './storage';
import { showNotificationSW } from './notificationService';
import { getNotifPrefs } from './notifPrefs';
import { getLang } from './i18n';
import { checkNews, readNewsState, writeNewsState } from './newsAlerts';
import { refreshInstantNews } from './webPush';
import { followedAnimeKeys } from './notifWatch';
import { isEpisodesAlertsOn } from './episodeChecker';

const TAG = 'zord-news';

function readerState() {
  const prefs = getNotifPrefs();
  const library = ['anime', 'manga'].flatMap((section) => getSection(section).map((item) => ({ ...item, section })));
  return {
    lang: getLang(),
    mode: prefs.newsMode,
    // The followed anime go first: the server uses them for episodes, and cuts very long lists at the end.
    works: [...(isEpisodesAlertsOn() ? followedAnimeKeys() : []), ...(prefs.reminders ? followedAnimeKeys(`remind:${prefs.leadMinutes}`) : []), ...library.filter((i) => i.malId).map((i) => `${i.section}:${i.malId}`)],
    titles: [...new Set(library.map((i) => i.title).filter(Boolean))],
    quiet: { on: prefs.quietOn, start: prefs.quietStart, end: prefs.quietEnd },
  };
}

const bell = (n) => addNotification({ type: 'news', title: n.title, message: n.message, imageUrl: n.imageUrl, path: n.path });

/** Lets an installed app look for news every few hours while it is closed. */
async function wakeForNews(on) {
  try {
    const periodic = /** @type {any} */ (await navigator.serviceWorker.ready).periodicSync;
    // The server watches chapters now; this older wake-up has nothing left to do.
    await periodic?.unregister('zord-chapters');
    if (on) await periodic?.register(TAG, { minInterval: 3 * 60 * 60 * 1000 });
    else await periodic?.unregister(TAG);
  } catch { /* the browser decides who may wake up */ }
}

/** Save a changed choice at once, so the closed app and the server follow it too. */
export async function saveNewsChoices() {
  const reader = readerState();
  await writeNewsState({ ...(await readNewsState()), ...reader });
  refreshInstantNews(reader).catch(() => { /* next launch */ });
  wakeForNews(getNotifPrefs().newsMode !== 'off');
}

/** Keeps the server's copy of this device's choices current while the app is open. */
export const syncAlertChoices = () => refreshInstantNews(readerState());

export async function checkNewsForLibrary() {
  try {
    // Alerts that rang while the app was closed belong in the bell as well.
    const { pending = [] } = await readNewsState();
    pending.forEach(bell);
    const reader = readerState();
    // First, and not awaited: the server must know even when the feed fails.
    refreshInstantNews(reader).catch(() => { /* next launch */ });
    await checkNews({ ...reader, pending: [] }, async (alert, image, article) => {
      const { title, body, path, ...rest } = alert;
      bell({ title, message: body.split('\n')[0], imageUrl: article.image_url, path });
      // Not awaited: without a service worker the wait never ends.
      showNotificationSW(title, { body, workImage: image, tag: rest.tag, data: rest.data, actions: rest.actions }).catch(() => {});
    });
    wakeForNews(getNotifPrefs().newsMode !== 'off');
  } catch { /* offline: next launch */ }
}
