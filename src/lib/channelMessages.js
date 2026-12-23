/**
 * Shared wording for the Telegram and Discord channels. WhatsApp posts have
 * their own format in whatsappFormat.js.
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
