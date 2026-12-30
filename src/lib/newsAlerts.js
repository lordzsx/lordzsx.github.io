/**
 * Which news deserves an alert, and what the alert says, shows and opens.
 *
 * The app runs this on every launch, and the service worker runs the very same
 * code while the app is closed: scripts/publish-pages.mjs joins this file with
 * the two it imports into /news-alerts.js. So keep it free of React, of
 * localStorage and of any other import.
 */
import { articleKey, newsCardName, newsPriority, newsTopic } from './whatsappFormat.js';
import { BLOCKED_KEYWORDS, BLOCKED_WHOLE_WORDS } from './contentRules.js';

const FEED_URL = '/data/news.json';
const WIDE_CARDS = 'https://raw.githubusercontent.com/lordzsx/lordzsx.github.io/news-cards';
const STATE_CACHE = 'zord-news-v1';
const STATE_PATH = '/__zord_news.json';
const FRESH_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_ALERTS = 3;
const MAX_SEEN = 1500;

const TOPICS_AR = {
  'Heads up': 'تنبيه', 'In memory': 'في الذاكرة', 'The end': 'نهاية عمل', Milestone: 'إنجاز',
  'New trailer': 'عرض دعائي', 'Release date': 'موعد العرض', Announced: 'إعلان جديد', Music: 'موسيقى',
  Cast: 'طاقم العمل', 'New visual': 'ملصق جديد', Manga: 'مانغا', 'Anime news': 'أنمي',
};

export const articlePath = (a) => `/news/${articleKey(a)}`;

/** What kind of news this is, in one or two words. */
export function topicLabel(a, lang = 'ar') {
  const label = newsTopic(a?.headline_en, a?.category).label;
  if (label !== 'Anime news') return lang === 'en' ? label : TOPICS_AR[label] || label;
  // No clear subject: the section is the honest answer.
  if (lang !== 'en') return a?.category || 'أنمي';
  return { 'أفلام': 'Movies', 'ألعاب': 'Games', 'مانغا': 'Manga' }[a?.category] || 'Anime';
}

const plain = (value) => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The library title an article is about, or an empty string. */
export function libraryMatch(a, state) {
  const work = a?.work;
  if (work?.malId && (state?.works || []).includes(`${work.type}:${work.malId}`)) return work.title || '';
  const text = ` ${plain(`${a?.headline_en || ''} ${a?.headline || ''} ${work?.title || ''}`)} `;
  // A one-word title ("Another", "Monster") is too common to trust in a headline.
  return (state?.titles || []).find((title) => {
    const t = plain(title);
    return t.includes(' ') && t.length > 6 && text.includes(` ${t} `);
  }) || '';
}

function isHidden(a) {
  const text = `${a.headline || ''} ${a.headline_en || ''} ${a.summary || ''} ${a.summary_en || ''}`.toLowerCase();
  return BLOCKED_KEYWORDS.some((word) => text.includes(word.toLowerCase()))
    || BLOCKED_WHOLE_WORDS.some((word) => new RegExp(`(?:^|[^a-z0-9])${word}(?:$|[^a-z0-9])`).test(text));
}

/**
 * New articles worth an alert under the reader's choice:
 *   all        every new article
 *   important  the reader's works, and big announcements about any work
 *   mine       only the reader's works
 *   off        nothing
 * Everything looked at counts as seen, so an article rings once at most. The
 * first run only remembers what is already published.
 */
export function pickNews(articles, state = {}, now = Date.now()) {
  const known = new Set(state.seen || []);
  const fresh = articles.filter((a) => a?.source_url && !known.has(articleKey(a)));
  const seen = [...(state.seen || []), ...fresh.map(articleKey)].slice(-MAX_SEEN);
  const mode = state.mode || 'important';
  if (!state.seen || mode === 'off') return { alerts: [], seen };
  const alerts = fresh
    .filter((a) => a.image_url && now - Date.parse(a.published_at || '') < FRESH_MS && !isHidden(a))
    .map((article) => ({ article, mine: libraryMatch(article, state) }))
    // AniList entries are additions to a catalogue, not news stories.
    .filter(({ article, mine }) => mode === 'all' || mine
      || (mode === 'important' && article.source_name !== 'AniList' && newsPriority(article) === 3))
    .sort((a, b) => Number(!!b.mine) - Number(!!a.mine)
      || Date.parse(b.article.published_at) - Date.parse(a.article.published_at))
    .slice(0, MAX_ALERTS);
  return { alerts, seen };
}

/** True inside the reader's quiet hours, which may wrap past midnight. */
export function quietNow(quiet, now = new Date()) {
  if (!quiet?.on || quiet.start === quiet.end) return false;
  const m = now.getHours() * 60 + now.getMinutes();
  return quiet.start < quiet.end ? m >= quiet.start && m < quiet.end : m >= quiet.start || m < quiet.end;
}

const firstSentence = (text) => /^.{30,}?[.!?؟](?=\s|$)/.exec(text)?.[0] || text;

/** Title, text and destinations of the alert for one article. */
export function newsAlert({ article: a, mine }, state = {}) {
  const en = state.lang === 'en';
  const headline = (en && a.headline_en) || a.headline;
  const summary = String((en && a.summary_en) || a.summary || '').trim();
  const about = mine
    ? (en ? `From your list: ${mine}` : `من قائمتك: ${mine}`)
    : topicLabel(a, state.lang);
  const path = articlePath(a);
  const work = a.work?.malId ? `/discover/${a.work.type === 'manga' ? 'manga' : 'anime'}/${a.work.malId}` : '';
  return {
    title: headline,
    body: `${about}\n${firstSentence(summary)}`,
    tag: `news_${articleKey(a)}`,
    path,
    data: { path, ...(work ? { actions: { work } } : {}) },
    actions: [
      { action: 'open', title: en ? 'Read the news' : 'اقرأ الخبر' },
      ...(work ? [{ action: 'work', title: en ? 'Work page' : 'صفحة العمل' }] : []),
    ],
  };
}

/**
 * The picture for an alert. Phones crop it to a wide strip, which cuts a poster
 * in half, so the news workflow draws a wide version holding the whole picture.
 */
export async function alertImage(a) {
  const wide = `${WIDE_CARDS}/${(await newsCardName(a.source_url)).replace('.jpg', '-wide.jpg')}`;
  try {
    const r = await fetch(wide, { method: 'HEAD' });
    if (r.ok) return wide;
  } catch { /* offline or not drawn: the article's own picture */ }
  return a.image_url;
}

export async function readNewsState() {
  try {
    const hit = await (await caches.open(STATE_CACHE)).match(STATE_PATH);
    return hit ? await hit.json() : {};
  } catch { return {}; }
}

export async function writeNewsState(state) {
  try {
    await (await caches.open(STATE_CACHE)).put(STATE_PATH, new Response(JSON.stringify(state), { headers: { 'Content-Type': 'application/json' } }));
  } catch { /* private window: this device starts over next time */ }
}

/** Look for new articles once. `show(alert, image, article)` displays each one. */
export async function checkNews(changes, show) {
  const state = { ...(await readNewsState()), ...changes };
  const r = await fetch(`${FEED_URL}?v=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) return [];
  const { alerts, seen } = pickNews((await r.json())?.articles || [], state);
  // Saved before anything is shown: a crash must not ring the same news twice.
  await writeNewsState({ ...state, seen });
  for (const item of alerts) {
    await show(newsAlert(item, state), await alertImage(item.article), item.article, state);
  }
  return alerts;
}
