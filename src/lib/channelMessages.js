/**
 * Shared wording for the community channels (Telegram / Discord / WhatsApp).
 * Kept plain-text so the same announcement reads correctly everywhere.
 */
const SITE = 'https://lordzsx.github.io/';

const KIND = {
  update: { emoji: '🚀', label: 'تحديث' },
  news: { emoji: '📰', label: 'خبر' },
  problem: { emoji: '⚠️', label: 'مشكلة' },
  fixed: { emoji: '✅', label: 'تم الإصلاح' },
};

export function buildChannelMessage({ kind = 'news', title = '', lines = [] } = {}) {
  const meta = KIND[kind] || KIND.news;
  return [
    `${meta.emoji} ${meta.label} • My Zord`,
    `**${String(title).trim()}**`,
    '',
    ...lines.map((line) => `• ${String(line).trim()}`).filter((line) => line !== '•'),
    '',
    `🔗 ${SITE}`,
  ].join('\n');
}

const WA_HASHTAGS = {
  update: '#تحديث',
  news: '#خبر',
  problem: '#تنبيه',
  fixed: '#إصلاح',
};

/**
 * WhatsApp-channel caption, styled after "Anime Spotlight"-type anime/manga
 * channels: a short bold headline led by a prominent emoji, an optional
 * spoiler warning placed before any sensitive details, the bullet lines,
 * then a link and hashtags at the very end. WhatsApp bolds with single
 * asterisks (not Markdown's **), which is why this is a separate builder
 * from buildChannelMessage above (that one is a Discord/Telegram-flavored
 * preview approximation, never actually sent to WhatsApp as-is).
 */
export function buildWhatsAppMessage({ kind = 'news', title = '', lines = [], spoiler = false } = {}) {
  const meta = KIND[kind] || KIND.news;
  return [
    `${meta.emoji} *${String(title).trim()}*`,
    '',
    ...(spoiler ? ['⚠️ تحذير حرق (سبويلر) — تابع فقط إن كنت لا تمانع معرفة التفاصيل', ''] : []),
    ...lines.map((line) => `▪ ${String(line).trim()}`).filter((line) => line !== '▪'),
    '',
    `🔗 ${SITE}`,
    '',
    `${WA_HASHTAGS[kind] || WA_HASHTAGS.news} #My_Zord`,
  ].join('\n');
}
