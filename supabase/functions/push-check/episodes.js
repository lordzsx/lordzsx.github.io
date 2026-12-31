import { reminderText } from '../../../src/lib/releaseAlerts.js';

/** The rules of the episode alerts, without network or database, so they can be tested. */
// The site hides these, so nothing about them is pushed (src/lib/contentRules.js).
const HIDDEN_TAGS = ["Boys' Love", "Girls' Love", 'Yaoi', 'Yuri'];
const allowed = (m) => !m.isAdult && !(m.tags || []).some((t) => HIDDEN_TAGS.includes(t.name) && t.rank >= 60);

const titleOf = (m) => m.title?.english || m.title?.romaji || 'My Zord';
const coverOf = (m) => m.coverImage?.extraLarge || m.coverImage?.large || undefined;

export const SCHEDULE_QUERY = `query($from:Int,$to:Int,$page:Int){ Page(page:$page, perPage:50){ pageInfo{ hasNextPage }
  airingSchedules(airingAt_greater:$from, airingAt_lesser:$to, sort:[TIME]){ episode airingAt media{ id idMal isAdult title{ romaji english } coverImage{ extraLarge large } tags{ name rank } } } } }`;

/** One entry per work, with its newest episode. */
export function newestEpisodes(schedules = []) {
  const works = new Map();
  for (const { episode, media } of schedules) {
    if (!media || !(episode > 0) || !allowed(media)) continue;
    if (episode > (works.get(media.id)?.number ?? 0)) works.set(media.id, { number: episode, media });
  }
  return [...works.values()];
}

// The choices in Settings (LEAD_OPTIONS in src/lib/notifPrefs.js). A run comes every
// ten minutes, so each covers up to five minutes before the chosen time and five after.
export const LEADS = [5, 15, 30, 60];
export const LATEST_LEAD_SEC = 65 * 60;

/** The reminders due now: one per episode and chosen time, with the minutes really left. */
export function dueReminders(schedules = [], now = Date.now() / 1000) {
  const due = [];
  for (const { episode, airingAt, media } of schedules) {
    if (!media || !(episode > 0) || !allowed(media) || airingAt <= now) continue;
    const minutes = Math.max(1, Math.round((airingAt - now) / 60));
    // Two episodes on the same day at the same time: remind of the first only.
    if (due.some((d) => d.media.id === media.id)) continue;
    for (const lead of LEADS) if (minutes <= lead + 5) due.push({ number: episode, media, minutes, lead });
  }
  return due;
}

export const reminderKey = ({ media, number, lead }) => `remind:${media.id}:${number}:${lead}`;

export function reminderPayload({ media, number, minutes }, lang) {
  const path = `/discover/anime/${media.idMal || `al/${media.id}`}`;
  return {
    ...reminderText(titleOf(media), number, minutes, lang),
    image: coverOf(media),
    tag: `reminder_${media.idMal || `al:${media.id}`}_${number}`,
    data: { url: path, path },
  };
}

/** Remembered with the pushed news, so an episode is sent once. */
export const episodeKey = ({ media, number }) => `episode:${media.id}:${number}`;

/** How a device's saved list names this work (src/lib/notifWatch.js). */
export const followKeys = ({ media }, kind = 'follow') => [media.idMal && `anime:${kind}:${media.idMal}`, `anime:${kind}:al:${media.id}`].filter(Boolean);

export function episodePayload({ media, number }, lang) {
  const path = `/discover/anime/${media.idMal || `al/${media.id}`}?ep=${number}`;
  return {
    title: titleOf(media),
    body: lang === 'en' ? `Episode ${number} is out` : `صدرت الحلقة ${number}`,
    image: coverOf(media),
    // Same tag as the in-app alert, so one episode is one notification.
    tag: `anime_${media.idMal || `al:${media.id}`}_${number}`,
    data: { url: path, path },
  };
}
