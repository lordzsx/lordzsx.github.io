/**
 * premiereWatch.js: moves a library work out of «قريباً» the moment it comes out.
 *
 * While the app is open it asks AniList about the works still waiting: when the
 * app opens, when it comes back to the front, every 15 minutes, and at the very
 * minute the nearest one starts. The plan status itself follows from the saved
 * release state (nextAutoLibraryStatus in smartStatus.js).
 */
import { getSection, updateItemsBatch } from './storage';
import { isNotStarted } from './smartStatus';
import { hasPremiered, premiereAt, savedStatusFor } from './premiere.js';
import { chaptersOut, fetchLibraryMedia } from './libraryUpdater';

const ASK_EVERY = 15 * 60 * 1000;
const RETRY_AFTER = 60 * 1000;
const START_DELAY = 3000;

const asked = new Map(); // "section|malId" -> when it was last asked about
const known = new Map(); // "section|malId" -> { media, chapter }
let running = null;
let failed = false;

const keyOf = (section, item) => `${section}|${item.malId}`;
const waiting = (section) => getSection(section).filter((item) => item.malId && isNotStarted({ airingStatus: item.airingStatus }));

/** Ask about works not asked recently, and about those whose hour has come. */
async function ask(now) {
  failed = false;
  for (const section of ['anime', 'manga']) {
    const items = waiting(section).filter((item) => {
      const key = keyOf(section, item);
      const at = premiereAt(known.get(key)?.media);
      const last = asked.get(key) || 0;
      return now - last >= ASK_EVERY || (at !== null && at <= now && last < at);
    });
    if (!items.length) continue;
    items.forEach((item) => asked.set(keyOf(section, item), now));
    const media = await fetchLibraryMedia(section, items);
    // Nothing came back at all: the network or AniList failed, so ask again soon.
    if (!media.size) {
      failed = true;
      items.forEach((item) => asked.set(keyOf(section, item), now - ASK_EVERY + RETRY_AFTER));
    }
    const out = await chaptersOut(section, media);
    media.forEach((m, id) => known.set(`${section}|${id}`, { media: m, chapter: out.get(id)?.number || 0 }));
  }
}

function moveStarted(now) {
  for (const section of ['anime', 'manga']) {
    const updates = new Map();
    for (const item of waiting(section)) {
      const answer = known.get(keyOf(section, item));
      if (answer && hasPremiered(answer.media, now, answer.chapter)) updates.set(item.id, { airingStatus: savedStatusFor(item, answer.media, now, answer.chapter) });
    }
    updateItemsBatch(section, updates);
  }
}

/** Milliseconds until the nearest waiting work starts, or null. */
function nextStart(now) {
  let next = null;
  for (const section of ['anime', 'manga']) {
    for (const item of waiting(section)) {
      const at = premiereAt(known.get(keyOf(section, item))?.media);
      if (at !== null && at > now && (next === null || at < next)) next = at;
    }
  }
  return next === null ? null : next - now;
}

export function checkPremieres() {
  running ||= (async () => {
    try {
      await ask(Date.now());
      moveStarted(Date.now());
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Keep watching until the returned function is called. */
export function watchPremieres() {
  let timer = null;
  let stopped = false;
  const plan = (ms) => {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(run, ms);
  };
  const run = async () => {
    if (document.visibilityState === 'hidden') return; // the return to the front runs it
    await checkPremieres().catch(() => {});
    const next = nextStart(Date.now());
    plan(Math.min(failed ? RETRY_AFTER : ASK_EVERY, next === null ? ASK_EVERY : next + 1000));
  };
  // The account's rows can arrive after the first check and still say "not
  // released"; works already asked about are settled without a new request.
  const soon = () => plan(START_DELAY);
  const onVisible = () => { if (document.visibilityState === 'visible') plan(0); };
  soon();
  window.addEventListener('zord_data_changed', soon);
  window.addEventListener('online', soon);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopped = true;
    clearTimeout(timer);
    window.removeEventListener('zord_data_changed', soon);
    window.removeEventListener('online', soon);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
