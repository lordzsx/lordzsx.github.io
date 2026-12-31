/** The rules of the episode alerts, without network or database, so they can be tested. */
// The site hides these, so nothing about them is pushed (src/lib/contentRules.js).
const HIDDEN_TAGS = ["Boys' Love", "Girls' Love", 'Yaoi', 'Yuri'];
const allowed = (m) => !m.isAdult && !(m.tags || []).some((t) => HIDDEN_TAGS.includes(t.name) && t.rank >= 60);

export const AIRED_QUERY = `query($from:Int,$to:Int,$page:Int){ Page(page:$page, perPage:50){ pageInfo{ hasNextPage }
  airingSchedules(airingAt_greater:$from, airingAt_lesser:$to, sort:[TIME]){ episode media{ id idMal isAdult title{ romaji english } coverImage{ extraLarge large } tags{ name rank } } } } }`;

/** One entry per work, with its newest episode. */
export function newestEpisodes(schedules = []) {
  const works = new Map();
  for (const { episode, media } of schedules) {
    if (!media || !(episode > 0) || !allowed(media)) continue;
    if (episode > (works.get(media.id)?.number ?? 0)) works.set(media.id, { number: episode, media });
  }
  return [...works.values()];
}

/** Remembered with the pushed news, so an episode is sent once. */
export const episodeKey = ({ media, number }) => `episode:${media.id}:${number}`;

/** How a device's saved list names this work (src/lib/notifWatch.js). */
export const followKeys = ({ media }) => [media.idMal && `anime:follow:${media.idMal}`, `anime:follow:al:${media.id}`].filter(Boolean);

export function episodePayload({ media, number }, lang) {
  const path = `/discover/anime/${media.idMal || `al/${media.id}`}?ep=${number}`;
  return {
    title: media.title?.english || media.title?.romaji || 'My Zord',
    body: lang === 'en' ? `Episode ${number} is out` : `صدرت الحلقة ${number}`,
    image: media.coverImage?.extraLarge || media.coverImage?.large || undefined,
    // Same tag as the in-app alert, so one episode is one notification.
    tag: `anime_${media.idMal || `al:${media.id}`}_${number}`,
    data: { url: path, path },
  };
}
