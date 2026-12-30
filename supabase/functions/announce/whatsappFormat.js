/**
 * Posts for our channels: WhatsApp, Telegram and Discord. They are in English
 * and read in one glance: a bold headline, one sentence, one link. The picture
 * says the rest. Each post is written once, in WhatsApp's own formatting, and
 * toTelegram / toDiscord turn that text into theirs.
 *
 * The edge functions cannot import from src/, so supabase/functions/announce
 * and supabase/functions/release-notifier each hold an exact copy of this
 * file. whatsappFormat.test.js fails if the copies differ.
 */
const SITE = 'https://lordzsx.github.io';

// The first match wins, so the more specific subjects come first.
// Each has the emoji for the caption and the label printed on the picture.
const NEWS_TOPICS = [
  [/\b(delay(ed|s)?|postponed?|hiatus|cancel(l?ed|s)?|suspend(s|ed)?|apologi[sz]es?|ceases?)\b/i, '⚠️', 'Heads up'],
  [/\b(dies|passed away|passes away|death of|obituary)\b/i, '🕊️', 'In memory'],
  [/\b(ends|to end|final (chapter|episode|volume|arc))\b/i, '💔', 'The end'],
  [/\b(awards?|box office|million|billion|record|copies)\b/i, '🏆', 'Milestone'],
  [/\b(trailer|teaser|promo|pv|video)\b/i, '🎬', 'New trailer'],
  [/\b(broadcast|release|premiere|air|airing|the) dates?\b/i, '📅', 'Release date'],
  [/\b((new|\d(st|nd|rd|th)|second|third|fourth|fifth|final) season|season \d|sequel|adaptation|(anime|manga) announced|announce[sd]?|announcing|green ?lit|spin-?off|gets? .*anime|new anime)\b/i, '🚨', 'Announced'],
  [/\b(premieres?|debuts?|starts?|stream(s|ing)?)\b/i, '📅', 'Release date'],
  [/\b(theme songs?|opening|soundtrack|music|songs?)\b/i, '🎵', 'Music'],
  [/\b(casts?|voice actors?|staff|director)\b/i, '🎙️', 'Cast'],
  [/\b(visual|poster|illustration|artwork|image)\b/i, '🖼️', 'New visual'],
  [/\b(manga|manhwa|manhua|webtoon|novel)\b/i, '📖', 'Manga'],
];

const ANNOUNCEMENTS = {
  update: { icon: '🚀', label: 'New update' },
  news: { icon: '📣', label: '' },
  problem: { icon: '⚠️', label: 'Known issue' },
  fixed: { icon: '✅', label: 'Fixed' },
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const hasArabic = (value) => /[\u0600-\u06FF]/.test(String(value ?? ''));

// Characters WhatsApp reads as formatting would break the bold headline.
export const clean = (value) => String(value ?? '').replace(/[*_~`]/g, ' ').replace(/\s+/g, ' ').trim();

export function shorten(value, max) {
  const text = clean(value);
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.5)).replace(/[\s,:;.\-–]+$/, '')}…`;
}

export const join = (blocks) => blocks.filter(Boolean).join('\n\n');

/** 3 = big news, 1 = small. Only the most important news reaches WhatsApp. */
export function newsPriority(article = {}) {
  const { icon } = newsTopic(article.headline_en, article.category);
  if (icon === '🚨') return 3;
  return ['⚠️', '🕊️', '💔', '🏆', '🎬', '📅'].includes(icon) ? 2 : 1;
}

export function newsTopic(headline, category = '') {
  const hit = NEWS_TOPICS.find(([pattern]) => pattern.test(String(headline || '')));
  if (hit) return { icon: hit[1], label: hit[2] };
  return category === 'مانغا' ? { icon: '📖', label: 'Manga' } : { icon: '📰', label: 'Anime news' };
}

/**
 * Several sites report the same announcement in different words. Posts with
 * the same key are the same news, and only the first one is kept.
 */
export function newsKey(article = {}) {
  const { icon } = newsTopic(article.headline_en, article.category);
  return article.work?.malId && ['🚨', '💔', '📅'].includes(icon) ? `news-${article.work.malId}-${icon === '🚨' ? 'new' : icon === '💔' ? 'end' : 'date'}` : null;
}

/** An article reaches the channels only if its English text really is English. */
export const isEnglish = (article = {}) => !!article.headline_en && !hasArabic(article.headline_en);

/** The one sentence under the headline. */
function newsLine(article) {
  const summary = clean(article.summary_en);
  if (!summary || hasArabic(summary)) return '';
  // Our own AniList articles repeat the headline: only the date and studio are new.
  if (article.source_name === 'AniList') {
    const [, year, month] = /Expected: (\d{4})(?:\/(\d{1,2}))?/.exec(summary) || [];
    const studio = /Studio: (.+?)\.?$/.exec(summary)?.[1];
    const when = year ? `Coming ${month ? `${MONTHS[month - 1]} ` : 'in '}${year}` : '';
    if (when) return `${when}${studio ? `, made by ${studio}` : ''}.`;
    return studio ? `Made by ${studio}.` : '';
  }
  const first = /^.{40,}?[.!?](?=\s+["'A-Z]|$)/.exec(summary)?.[0] || summary;
  return shorten(first, 180);
}

/**
 * Name of the branded picture that scripts/whatsapp/news-cards.mjs draws for an
 * article. The notifier works the name out from the article alone.
 */
export async function newsCardName(sourceUrl) {
  const hash = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(String(sourceUrl)));
  return `${[...new Uint8Array(hash)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('')}.jpg`;
}

const CARDS = 'https://raw.githubusercontent.com/lordzsx/lordzsx.github.io/news-cards';

/** The branded picture when it has been published, else the article's own. */
export async function newsImage(article) {
  const card = `${CARDS}/${await newsCardName(article.source_url)}`;
  try {
    const r = await fetch(card, { method: 'HEAD', signal: AbortSignal.timeout(6000) });
    if (r.ok) return card;
  } catch { /* use the article's picture */ }
  return article.image_url || '';
}

/** Branded picture for an announcement sent without one. */
export const announcementImage = (kind, site = SITE) => `${site}/brand/whatsapp-${ANNOUNCEMENTS[kind] ? kind : 'news'}.jpg`;

/** Short id of an article, used in its address: /news/<key>. */
export function articleKey(a) {
  let h = 5381;
  const str = String(a?.source_url || a?.headline || '');
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Caption for one Zord News article. Its link opens the article itself. */
export function buildNewsPost(article = {}, site = SITE) {
  const { trailer } = article;
  const { icon } = newsTopic(article.headline_en, article.category);
  const page = article.source_url ? `${site}/news/${articleKey(article)}` : '';
  return join([
    `${icon} *${shorten(article.headline_en, 120)}*`,
    newsLine(article),
    [
      trailer?.site === 'youtube' && trailer.id ? `▶️ https://youtu.be/${trailer.id}` : '',
      page ? `🔗 ${page}` : '',
    ].filter(Boolean).join('\n'),
  ]);
}

/** Caption for an official announcement written in the admin panel. */
export function buildAnnouncementPost({ kind = 'news', title = '', lines = [], spoiler = false } = {}, site = SITE) {
  const meta = ANNOUNCEMENTS[kind] || ANNOUNCEMENTS.news;
  // Written by an admin: kept as typed, so links and deliberate formatting survive.
  const points = lines.map((line) => String(line ?? '').trim()).filter(Boolean);
  return join([
    `${meta.icon} *${meta.label ? `${meta.label}: ` : ''}${clean(title)}*`,
    spoiler ? '🚫 *Spoilers ahead*' : '',
    // A single line reads as a paragraph, several as a list.
    points.length === 1 ? points[0] : points.map((point) => `• ${point}`).join('\n'),
    `🔗 ${site}`,
  ]);
}

const dayName = (seconds) => {
  const d = new Date(seconds * 1000);
  return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}`;
};

/** A new episode, with the date of the next one. */
export function buildEpisodePost({ title, episode, total, nextAt, malId }, site = SITE) {
  const last = total && episode >= total;
  return join([
    `📺 *${shorten(title, 100)}*`,
    [last ? `Episode ${episode} is out, and it is the last one.` : `Episode ${episode}${total ? ` of ${total}` : ''} is out.`, !last && nextAt ? `Next one: ${dayName(nextAt)}.` : ''].filter(Boolean).join(' '),
    `🔗 ${site}/discover/anime/${malId}?ep=${episode}`,
  ]);
}

/** A new chapter. Its own title is shown when it has one. */
export function buildChapterPost({ title, chapter, name, malId }, site = SITE) {
  return join([
    `📖 *${shorten(title, 100)}*`,
    `Chapter ${chapter} is out${clean(name) ? `: ${shorten(name, 80)}` : ''}.`,
    `🔗 ${site}/discover/manga/${malId}?chapter=${chapter}`,
  ]);
}

// ── the same post on Telegram and Discord ──
const LINK = /^(🔗|▶️) (https:\/\/\S+)$/;
const linkLabel = (icon, url, site) => (icon === '▶️' ? 'Watch the trailer' : url.startsWith(site) ? 'Open in My Zord' : 'Read more');

/** Text without its link lines, and those links on their own. */
function splitLinks(text, site) {
  const links = [];
  const body = String(text).split('\n').filter((line) => {
    const [, icon, url] = LINK.exec(line) || [];
    if (url) links.push({ text: linkLabel(icon, url, site), url });
    return !url;
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { body, links };
}

/** HTML, and the links as buttons under the post. */
export function toTelegram(text, site = SITE) {
  const { body, links } = splitLinks(text, site);
  const html = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
  return { html, buttons: links.length ? { inline_keyboard: [links] } : undefined };
}

/** An embed: the headline is its title and opens the main link. */
export function toDiscord(text, site = SITE) {
  const { body, links } = splitLinks(text, site);
  const [headline, ...rest] = body.split('\n');
  const main = links.find((l) => l.text !== 'Watch the trailer') || links[0];
  const others = links.filter((l) => l !== main).map((l) => `[${l.text}](${l.url})`);
  return {
    title: headline.replace(/\*/g, '').slice(0, 256),
    ...(main ? { url: main.url } : {}),
    description: join([rest.join('\n').trim().replace(/\*([^*\n]+)\*/g, '**$1**'), others.join('\n')]).slice(0, 4000) || undefined,
  };
}
