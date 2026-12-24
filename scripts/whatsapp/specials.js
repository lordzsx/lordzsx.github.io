/**
 * What the channel posts besides news: calendars, farewells, countdowns,
 * birthdays and picks. Everything comes from AniList; nothing is made up.
 *
 * Each builder gets `ask(query, variables)` and `today`, and returns posts:
 *   { slug, priority, hours, text, card, ar, path, items? }
 * The slug is what keeps a post from going out twice, and `card` is drawn by
 * card.html.mjs. `ar`, `path` and `items` are for the site's news page: the
 * Arabic headline, where the post leads, and the list in full. The AI accounts
 * of the social page (scripts/crew) use the same rules for what may be shown.
 */
import { BLOCKED_KEYWORDS } from '../../src/lib/contentRules.js';
import { clean, join, shorten } from '../../src/lib/whatsappFormat.js';

const SITE = 'https://lordzsx.github.io';
const DAY = 24 * 60 * 60 * 1000;
const RIYADH = 3 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SEASONS = [
  { id: 'WINTER', name: 'Winter', ar: 'شتاء', icon: '❄️' },
  { id: 'SPRING', name: 'Spring', ar: 'ربيع', icon: '🌸' },
  { id: 'SUMMER', name: 'Summer', ar: 'صيف', icon: '☀️' },
  { id: 'FALL', name: 'Fall', ar: 'خريف', icon: '🍁' },
];

// ── dates (all in Riyadh time, where the channel is run) ──
export function riyadhDay(now) {
  const d = new Date(now + RIYADH);
  const [y, m, day] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
  return { y, m, d: day, week: d.getUTCDay(), key: d.toISOString().slice(0, 10), start: Date.UTC(y, m - 1, day) - RIYADH };
}
export const fuzzy = (ms) => Number(new Date(ms + RIYADH).toISOString().slice(0, 10).replaceAll('-', ''));
const seasonOf = (y, m) => ({ ...SEASONS[Math.floor((m - 1) / 3)], year: y });
const dateOf = ({ year, month, day }) => (month ? `${MONTHS[month - 1]}${day ? ` ${day}` : ''}` : `${year}`);
const order = (s) => s.year * 10000 + (s.month || 13) * 100 + (s.day || 32);
export const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const clock = (seconds) => new Date(seconds * 1000 + RIYADH).toISOString().slice(11, 16);

export const titleOf = (m) => clean(m.title?.english || m.title?.romaji);
export const pathOf = (m) => (m.idMal ? `/discover/${m.type.toLowerCase()}/${m.idMal}` : '/');
const pageOf = (m) => `${SITE}${pathOf(m)}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** Names it by its own kind: a manhwa's readers do not call it a manga. */
const kindOf = (m) => (m.type === 'ANIME' ? 'anime' : { KR: 'manhwa', CN: 'manhua', TW: 'manhua' }[m.countryOfOrigin] || 'manga');

const FIELDS = `id idMal type format status episodes chapters popularity averageScore genres tags{ name rank } countryOfOrigin
  title{ romaji english } coverImage{ extraLarge } startDate{ year month day } endDate{ year month day }
  relations{ edges{ relationType node{ type format status } } }`;
export const LIST = (args) => `query($page:Int=1){ Page(page:$page, perPage:50){ media(isAdult:false, ${args}){ ${FIELDS} } } }`;
// The site hides these (src/lib/contentRules.js), so the channels do too. Rank
// is how much of the work the tag describes, in percent.
const HIDDEN_TAGS = ["Boys' Love", "Girls' Love", 'Yaoi', 'Yuri'];
export const usable = (m) => m?.coverImage?.extraLarge && titleOf(m) && !m.genres?.includes('Ecchi')
  && !m.tags?.some((t) => HIDDEN_TAGS.includes(t.name) && t.rank >= 60) && !BLOCKED_KEYWORDS.some((word) => titleOf(m).toLowerCase().includes(word));
const list = async (ask, args) => ((await ask(LIST(args)))?.Page?.media || []).filter(usable);
export const isSequel = (m) => (m.relations?.edges || []).some((e) => e.relationType === 'PREQUEL' || e.relationType === 'PARENT');

// ── lists ──
const cell = (m, tag) => ({ image: m.coverImage.extraLarge, title: titleOf(m), tag });
const itemsOf = (list, tagOf) => list.map((m) => ({ tag: tagOf(m), title: titleOf(m), path: pathOf(m) }));
const lines = (items, tagOf) => items.map((m) => `*${tagOf(m)}*  ${shorten(titleOf(m), 46)}`).join('\n');

/** Premiere dates of the coming season, from two weeks before it starts. */
export async function seasonCalendar(ask, today) {
  const soon = riyadhDay(today.start + 14 * DAY);
  const isNew = (soon.m - 1) % 3 === 0 && soon.d <= 14;
  const season = isNew ? seasonOf(soon.y, soon.m) : seasonOf(today.y, today.m);
  if (!isNew && !((today.m - 1) % 3 === 0 && today.d <= 3)) return [];
  const shows = (await list(ask, `type:ANIME, season:${season.id}, seasonYear:${season.year}, format_in:[TV,ONA], sort:POPULARITY_DESC`))
    .filter((m) => m.startDate?.day && m.popularity > 3000).slice(0, 15);
  if (shows.length < 6) return [];
  const byDate = [...shows].sort((a, b) => order(a.startDate) - order(b.startDate));
  const best = new Set(shows.slice(0, 9));
  return [{
    slug: `season-${season.year}-${season.id.toLowerCase()}`, priority: 5, hours: 48,
    ar: `مواعيد أنميات ${season.ar} ${season.year}`, path: '/seasons', items: itemsOf(byDate, (m) => dateOf(m.startDate)),
    text: join([`${season.icon} *${season.name} ${season.year}: when your anime starts*`, lines(byDate, (m) => dateOf(m.startDate)), `🔗 ${SITE}/seasons`]),
    card: { type: 'grid', tone: season.id.toLowerCase(), title: `${season.name} ${season.year}`, line: 'Premiere dates', cells: byDate.filter((m) => best.has(m)).map((m) => cell(m, dateOf(m.startDate))) },
  }];
}

/** Next year's films, during December. */
export async function moviesOfNextYear(ask, today) {
  if (today.m !== 12) return [];
  const year = today.y + 1;
  const films = (await list(ask, `type:ANIME, format:MOVIE, startDate_greater:${year}0000, startDate_lesser:${year + 1}0000, sort:POPULARITY_DESC`))
    .filter((m) => m.startDate?.year === year).slice(0, 15);
  if (films.length < 6) return [];
  const byDate = [...films].sort((a, b) => order(a.startDate) - order(b.startDate));
  const best = new Set(films.slice(0, 9));
  const tag = (m) => (m.startDate.month ? dateOf(m.startDate) : 'TBA');
  return [{
    slug: `movies-${year}`, priority: 5, hours: 48,
    ar: `أفلام الأنمي القادمة في ${year}`, path: '/movies', items: itemsOf(byDate, tag),
    text: join([`🍿 *Anime movies coming in ${year}*`, lines(byDate, tag), 'Dates are for Japan.', `🔗 ${SITE}/movies`]),
    card: { type: 'grid', tone: 'gold', title: `Movies of ${year}`, line: 'Release dates in Japan', cells: byDate.filter((m) => best.has(m)).map((m) => cell(m, tag(m))) },
  }];
}

/** The season's highest rated shows, in its last ten days. */
export async function bestOfSeason(ask, today) {
  if (today.m % 3 !== 0 || today.d < 21) return [];
  const season = seasonOf(today.y, today.m);
  const shows = (await list(ask, `type:ANIME, season:${season.id}, seasonYear:${season.year}, format_in:[TV,ONA], popularity_greater:15000, sort:SCORE_DESC`))
    .filter((m) => m.averageScore).slice(0, 9);
  if (shows.length < 9) return [];
  return [{
    slug: `best-${season.year}-${season.id.toLowerCase()}`, priority: 4, hours: 48,
    ar: `أفضل أنميات ${season.ar} ${season.year}`, path: '/seasons', items: itemsOf(shows, (m) => `${m.averageScore}%`),
    text: join([`🏆 *The best of ${season.name} ${season.year}*`, lines(shows, (m) => `${m.averageScore}%`), 'Scores by AniList users. What is your number one?']),
    card: { type: 'grid', tone: season.id.toLowerCase(), title: `Best of ${season.name}`, line: `Highest rated anime, ${season.year}`, cells: shows.map((m) => cell(m, `${m.averageScore}%`)) },
  }];
}

/** Today's episodes, every morning. */
export async function airingToday(ask, today) {
  const from = today.start / 1000;
  const query = `query($page:Int){ Page(page:$page, perPage:50){ pageInfo{ hasNextPage } airingSchedules(airingAt_greater:${from - 1}, airingAt_lesser:${from + 86400}, sort:TIME){ episode airingAt media{ isAdult ${FIELDS} } } } }`;
  const all = [];
  for (let page = 1; page <= 4; page += 1) {
    const { airingSchedules = [], pageInfo } = (await ask(query, { page }))?.Page || {};
    all.push(...airingSchedules);
    if (!pageInfo?.hasNextPage) break;
  }
  const seen = new Set();
  const top = all.filter((a) => a.media && !a.media.isAdult && usable(a.media) && a.media.popularity > 1500 && !seen.has(a.media.id) && seen.add(a.media.id))
    .sort((a, b) => b.media.popularity - a.media.popularity).slice(0, 9)
    .sort((a, b) => a.airingAt - b.airingAt);
  if (top.length < 3) return [];
  const name = new Date(today.start + RIYADH).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  return [{
    slug: `today-${today.key}`, priority: 5, hours: 12,
    ar: `حلقات ${DAYS_AR[today.week]} الجديدة`, path: '/schedule', items: top.map((a) => ({ tag: clock(a.airingAt), title: `${titleOf(a.media)}, ep ${a.episode}`, path: pathOf(a.media) })),
    text: join([`📺 *${name}'s new episodes*`, top.map((a) => `*${clock(a.airingAt)}*  ${shorten(titleOf(a.media), 38)}, ep ${a.episode}`).join('\n'), 'Mecca time.', `🔗 ${SITE}/schedule`]),
    card: { type: 'grid', tone: 'ember', title: name, line: `New episodes, ${MONTHS[today.m - 1]} ${today.d}`, cells: top.map((a) => cell(a.media, clock(a.airingAt))) },
  }];
}

/** Friday: what everyone is watching. */
export async function trending(ask, today) {
  if (today.week !== 5) return [];
  const shows = (await list(ask, 'type:ANIME, status:RELEASING, format_in:[TV,ONA], sort:TRENDING_DESC')).slice(0, 9);
  if (shows.length < 9) return [];
  return [{
    slug: `trending-${today.key}`, priority: 4, hours: 24,
    ar: 'الأكثر رواجاً هذا الأسبوع', path: '/discover', items: shows.map((m, i) => ({ tag: `${i + 1}`, title: titleOf(m), path: pathOf(m) })),
    text: join(['🔥 *Trending this week*', shows.map((m, i) => `*${i + 1}*  ${shorten(titleOf(m), 46)}`).join('\n'), 'What are you watching?']),
    card: { type: 'grid', tone: 'ember', title: 'Trending', line: 'Most talked about anime this week', cells: shows.map((m, i) => cell(m, `${i + 1}`)) },
  }];
}

// ── one work ──
const feature = (m, card) => ({ type: 'feature', image: m.coverImage.extraLarge, title: titleOf(m), ...card });

function yearsBetween(a, b) {
  const years = (b?.year || 0) - (a?.year || 0) - ((b?.month || 12) < (a?.month || 1) ? 1 : 0);
  return a?.year && b?.year && years > 0 ? years : 0;
}

/** Popular works that just ended: a farewell for the last time, a wrap for a season. */
export async function endings(ask, today) {
  const until = fuzzy(today.start + DAY);
  const [manga, anime] = [
    await list(ask, `type:MANGA, status:FINISHED, format:MANGA, endDate_greater:${fuzzy(today.start - 14 * DAY)}, endDate_lesser:${until}, popularity_greater:25000, sort:POPULARITY_DESC`),
    await list(ask, `type:ANIME, status:FINISHED, format_in:[TV,ONA], endDate_greater:${fuzzy(today.start - 5 * DAY)}, endDate_lesser:${until}, popularity_greater:60000, sort:POPULARITY_DESC`),
  ];
  const goodbye = (m) => {
    const years = yearsBetween(m.startDate, m.endDate);
    const parts = [years ? plural(years, 'year') : '', m.chapters ? plural(m.chapters, 'chapter') : m.episodes ? plural(m.episodes, 'episode') : ''].filter(Boolean).join(' and ');
    const kind = kindOf(m);
    return {
      slug: `end-${m.id}`, priority: 5, hours: 48,
      ar: `وداعاً ${titleOf(m)}`, path: pathOf(m),
      text: join([`💔 *Goodbye, ${shorten(titleOf(m), 70)}*`, `${parts ? `After ${parts}, the` : 'The'} ${kind} has reached its end. Thank you for every ${m.type === 'ANIME' ? 'episode' : 'page'}.`, 'Leave a ❤️ if it meant something to you.', `🔗 ${pageOf(m)}`]),
      card: feature(m, { tone: 'farewell', label: 'Goodbye', line: m.startDate?.year ? `${m.startDate.year} to ${m.endDate.year}` : '' }),
    };
  };
  const wrap = (m) => ({
    slug: `end-${m.id}`, priority: 4, hours: 36,
    ar: `انتهى موسم ${titleOf(m)}`, path: pathOf(m),
    text: join([`🎬 *That's a wrap: ${shorten(titleOf(m), 70)}*`, `${m.episodes ? `All ${plural(m.episodes, 'episode')} are out` : 'The season is over'}. How was it?`, '🔥 Loved it   👍 Good   😴 Not for me', `🔗 ${pageOf(m)}`]),
    card: feature(m, { tone: 'ember', label: 'Season finale', line: m.episodes ? `${plural(m.episodes, 'episode')}, ready to binge` : '' }),
  });
  // AniList cannot say whether an anime will return, so only one that calls
  // itself the last gets a goodbye.
  const isLast = (m) => /final (season|chapters?|arc)|the final|last season/i.test(`${m.title.english || ''} ${m.title.romaji || ''}`);
  return [...manga.filter((m) => m.chapters === null || m.chapters >= 20).map(goodbye), ...anime.map((m) => (isLast(m) ? goodbye(m) : wrap(m)))];
}

/** The most awaited premieres: a week before, and the day before. */
export async function countdowns(ask, today) {
  const posts = [];
  for (const days of [7, 1]) {
    const [m] = await list(ask, `type:ANIME, status:NOT_YET_RELEASED, startDate:${fuzzy(today.start + days * DAY)}, popularity_greater:30000, sort:POPULARITY_DESC`);
    if (!m) continue;
    const date = dateOf(m.startDate);
    posts.push({
      slug: `soon-${m.id}-${days}`, priority: 5, hours: 20,
      ar: `${days === 1 ? 'غداً' : 'بعد أسبوع'}: ${titleOf(m)}`, path: pathOf(m),
      text: join([`⏳ *${days === 1 ? 'Tomorrow' : 'One week to go'}: ${shorten(titleOf(m), 70)}*`, `Premieres ${date} in Japan. Leave a 🔥 if you are ready.`, `🔗 ${pageOf(m)}`]),
      card: feature(m, { tone: 'ember', label: days === 1 ? 'Tomorrow' : 'One week to go', line: `Premieres ${date}` }),
    });
  }
  return posts;
}

/** A famous title that started on this day 5, 10, 15... years ago. */
export async function birthday(ask, today) {
  const years = [30, 25, 20, 15, 10, 5];
  const day = today.m * 100 + today.d;
  const parts = years.flatMap((n) => ['ANIME', 'MANGA'].map((type) => `y${n}${type}: Page(perPage:2){ media(type:${type}, isAdult:false, startDate:${(today.y - n) * 10000 + day}, popularity_greater:100000, sort:POPULARITY_DESC){ ${FIELDS} } }`));
  const data = await ask(`{ ${parts.join('\n')} }`) || {};
  const [m] = Object.values(data).flatMap((page) => page?.media || []).filter((x) => usable(x) && !isSequel(x)).sort((a, b) => b.popularity - a.popularity);
  if (!m) return [];
  const n = today.y - m.startDate.year;
  return [{
    slug: `birthday-${m.id}-${n}`, priority: 4, hours: 18,
    ar: `${n} سنة على انطلاق ${titleOf(m)}`, path: pathOf(m),
    text: join([`🎂 *${shorten(titleOf(m), 70)} turns ${n} today*`, `${m.format === 'MOVIE' ? 'The movie came out' : `The ${kindOf(m)} began`} on ${dateOf(m.startDate)}, ${m.startDate.year}. When did you discover it?`, `🔗 ${pageOf(m)}`]),
    card: feature(m, { tone: 'gold', label: `${n} years today`, line: `Since ${m.startDate.year}` }),
  }];
}

/** Wednesday: something great that few people know. */
export async function hiddenGem(ask, today) {
  if (today.week !== 3) return [];
  const gems = (await list(ask, 'type:ANIME, status:FINISHED, format_in:[TV,MOVIE], averageScore_greater:77, popularity_greater:8000, popularity_lesser:45000, countryOfOrigin:JP, sort:SCORE_DESC'))
    .filter((m) => !isSequel(m) && m.episodes);
  if (!gems.length) return [];
  const m = gems[Math.floor(today.start / (7 * DAY)) % gems.length];
  const length = m.format === 'MOVIE' ? 'One movie' : plural(m.episodes, 'episode');
  return [{
    slug: `gem-${m.id}`, priority: 2, hours: 30,
    ar: `جوهرة مخفية: ${titleOf(m)}`, path: pathOf(m),
    text: join([`💎 *Hidden gem: ${shorten(titleOf(m), 70)}*`, `${m.genres.slice(0, 3).join(', ')}. ${length}, rated ${m.averageScore}% on AniList, and still not talked about enough.`, `🔗 ${pageOf(m)}`]),
    card: feature(m, { tone: 'spring', label: 'Hidden gem', line: `${length}, rated ${m.averageScore}%` }),
  }];
}

export const BUILDERS = { airingToday, seasonCalendar, moviesOfNextYear, endings, countdowns, birthday, bestOfSeason, trending, hiddenGem };

/** Everything due now, most important first. One failing builder stops nothing. */
export async function buildSpecials(ask, now = Date.now(), warn = console.warn) {
  const today = riyadhDay(now);
  const posts = [];
  for (const [name, build] of Object.entries(BUILDERS)) {
    try { posts.push(...await build(ask, today)); } catch (e) { warn(`${name}: ${e.message}`); }
  }
  return posts.map((p) => ({ ...p, expires_at: new Date(now + p.hours * 60 * 60 * 1000).toISOString() }))
    .sort((a, b) => b.priority - a.priority);
}
