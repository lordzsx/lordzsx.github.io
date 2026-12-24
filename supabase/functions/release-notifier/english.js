// The channel is in English while the admins write in Arabic, so an Arabic
// post is translated as it enters the queue.
export const hasArabic = (text) => /[\u0600-\u06FF]/.test(text);

const PROMPT = `Translate this WhatsApp post from My Zord, an anime and manga site, into natural, short English.
Keep the line breaks, bullets, emoji, *bold* marks and links exactly where they are. Return only the post.
Site terms: مشغل = player, قارئ = reader, حلقة = episode, فصل = chapter, بطاقات = cards, مصدر = source, ترجمة = subtitles.

`;

async function gemini(text, key) {
  if (!key) return '';
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
    method: 'POST', signal: AbortSignal.timeout(9000),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: PROMPT + text }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 2000 } }),
  });
  if (!r.ok) return '';
  const parts = (await r.json())?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || '').join('').trim();
}

async function googleTranslate(text) {
  const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=en&dt=t', {
    method: 'POST', signal: AbortSignal.timeout(5000), body: new URLSearchParams({ q: text }),
  });
  return r.ok ? ((await r.json())[0] || []).map((part) => part?.[0] || '').join('').trim() : '';
}

const links = (text) => (text.match(/https?:\/\/[^\s*]+/g) || []).sort().join(' ');

/** English version of a post. If no translator answers, the post stays as written. */
export async function toEnglish(text, key) {
  if (!hasArabic(text)) return text;
  for (const translate of [gemini, googleTranslate]) {
    try {
      const english = await translate(text, key);
      if (english && !hasArabic(english) && links(english) === links(text)) return english;
    } catch { /* try the next one */ }
  }
  return text;
}
