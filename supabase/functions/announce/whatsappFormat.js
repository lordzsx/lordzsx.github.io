/**
 * WhatsApp channel posts, in the style of the big anime news channels:
 * picture on top, one punchy bold headline with its emoji, a short paragraph,
 * then the links and hashtags.
 *
 * The edge functions cannot import from src/, so supabase/functions/announce
 * and supabase/functions/release-notifier each hold an exact copy of this
 * file. whatsappFormat.test.js fails if the copies differ.
 */
const SITE = 'https://lordzsx.github.io';

// The first match wins, so the more specific subjects come first.
// Each has the emoji for the caption and the label printed on the picture.
const NEWS_TOPICS = [
  [/تأجيل|تؤجل|يتأجل|إيقاف|اعتذار|يعتذر|إلغاء/, '⚠️', 'تنويه'],
  [/وفاة|رحيل/, '🕊️', 'رحيل'],
  [/نهايتها|نهايته|انتهاء|ختام|الفصل الأخير|الحلقة الأخيرة/, '💔', 'نهاية'],
  [/جائزة|جوائز|شباك التذاكر|مبيعات|مليون/, '🏆', 'إنجاز'],
  [/موسم (ثان|ثالث|رابع|خامس|جديد)|جزء جديد|اقتباس|تحويل|مشروع أنمي|أنمي جديد|إنتاج/, '🚨', 'إعلان رسمي'],
  [/عرض (دعائي|ترويجي|تشويقي)|عرضاً (دعائي|ترويجي|تشويقي)|العرض (الدعائي|الترويجي|التشويقي)|عرضاً جديداً|العرض الرئيسي|عرضه الترويجي|إعلان رسمي|الفيديو|تريلر/, '🎬', 'عرض جديد'],
  [/موعد|مواعيد|تاريخ عرض|ابتداءً من|ينطلق|انطلاق/, '📅', 'موعد العرض'],
  [/أغاني|أغنية|شارة|شارات|موسيقى/, '🎵', 'موسيقى'],
  [/طاقم|ممثل|مؤدي/, '🎙️', 'طاقم العمل'],
  [/ملصق|بوستر|صورة رسمية|تصميم/, '🖼️', 'صورة جديدة'],
  [/مانغا|مانجا|مانهوا|مانها|ويبتون|رواية/, '📖', 'مانغا'],
];

const ANNOUNCEMENTS = {
  update: { icon: '🚀', label: 'تحديث جديد في My Zord', bullet: '✨', tag: '#تحديث' },
  news: { icon: '📰', label: '', bullet: '🔹', tag: '#خبر' },
  problem: { icon: '⚠️', label: 'تنبيه من My Zord', bullet: '🔸', tag: '#تنبيه' },
  fixed: { icon: '✅', label: 'تم الإصلاح', bullet: '☑️', tag: '#إصلاح' },
};

const FOLLOW = '> تابع القناة وفعّل 🔔 ليصلك كل جديد';

// Characters WhatsApp reads as formatting would break the bold headline.
const clean = (value) => String(value ?? '').replace(/[*_~`]/g, ' ').replace(/\s+/g, ' ').trim();

function shorten(value, max) {
  const text = clean(value);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('؟ '), cut.lastIndexOf('! '));
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.5)).replace(/[،,:؛.\s]+$/, '')}…`;
}

function workTag(title) {
  const tag = clean(title).replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  return tag && tag.length <= 32 && !/^\d+$/.test(tag) ? `#${tag}` : '';
}

const join = (blocks) => blocks.filter(Boolean).join('\n\n');

export function newsTopic(headline, category = '') {
  const hit = NEWS_TOPICS.find(([pattern]) => pattern.test(String(headline || '')));
  if (hit) return { icon: hit[1], label: hit[2] };
  return category === 'مانغا' ? { icon: '📖', label: 'مانغا' } : { icon: '📰', label: 'أخبار الأنمي' };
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

/** Caption for one Zord News article. */
export function buildNewsPost(article = {}, site = SITE) {
  const { work, trailer } = article;
  const category = clean(article.category);
  const topic = newsTopic(article.headline, category);
  const links = [
    trailer?.site === 'youtube' && trailer.id ? `🎬 العرض: https://youtu.be/${trailer.id}` : '',
    work?.malId ? `📲 صفحة العمل: ${site}/discover/${work.type}/${work.malId}` : '',
    // Without a work page of ours, the source is the only link to read more.
    article.source_name ? `📌 المصدر: ${clean(article.source_name)}${work?.malId || !article.source_url ? '' : `\n${article.source_url}`}` : '',
  ].filter(Boolean);
  const tags = [workTag(work?.title), category ? `#${category.replace(/\s+/g, '_')}` : '', '#MyZord'].filter(Boolean);
  return join([
    `${topic.icon} *${topic.label}*\n*${clean(article.headline)}*`,
    shorten(article.summary, 300),
    links.join('\n'),
    FOLLOW,
    tags.join(' '),
  ]);
}

/** Caption for an official announcement written in the admin panel. */
export function buildAnnouncementPost({ kind = 'news', title = '', lines = [], spoiler = false } = {}, site = SITE) {
  const meta = ANNOUNCEMENTS[kind] || ANNOUNCEMENTS.news;
  // Written by an admin: kept as typed, so links and deliberate formatting survive.
  const points = lines.map((line) => String(line ?? '').trim()).filter(Boolean);
  return join([
    meta.label ? `${meta.icon} *${meta.label}*\n*${clean(title)}*` : `${meta.icon} *${clean(title)}*`,
    spoiler ? '🚫 *تحذير: يحتوي على حرق للأحداث*' : '',
    // A single line reads as a paragraph, several as a list.
    points.length === 1 ? points[0] : points.map((point) => `${meta.bullet} ${point}`).join('\n'),
    `📲 ${site}`,
    FOLLOW,
    `${meta.tag} #MyZord`,
  ]);
}

/**
 * Posts to the WhatsApp channel through Whapi, with the picture when there is
 * one. If the picture is refused, the same post goes out as text.
 */
export async function sendWhatsAppPost({ apiBase, token, channelId, text, imageUrl = '', timeoutMs = 25000 }) {
  if (!token || !channelId) return { ok: false, image: false, error: 'not_configured' };
  const base = String(apiBase || 'https://gate.whapi.cloud').replace(/\/$/, '');
  const send = async (type, body) => {
    const r = await fetch(`${base}/messages/${type}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ to: channelId, ...body }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return r.ok ? '' : `${type} ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200)}`;
  };
  let error = '';
  if (/^https:\/\//.test(imageUrl)) {
    // No text fallback after a timeout: the picture post may still have gone out.
    try { error = await send('image', { media: imageUrl, caption: text }); } catch (e) { return { ok: false, image: true, error: String(e) }; }
    if (!error) return { ok: true, image: true, error: '' };
  }
  try {
    const textError = await send('text', { body: text });
    return { ok: !textError, image: false, error: [error, textError].filter(Boolean).join(' | ') };
  } catch (e) {
    return { ok: false, image: false, error: [error, String(e)].filter(Boolean).join(' | ') };
  }
}
