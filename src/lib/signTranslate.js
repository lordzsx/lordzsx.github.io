// Short sign/OCR translation cache. Google's public endpoint is the primary
// route; MyMemory is a no-retry fallback for the odd blocked request.
const cache = new Map();
const inflight = new Map();

const keyOf = (target, text) => `${target}\u0001${text}`;

async function googleTranslate(text, target, source = 'ja') {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(source || 'auto')}&tl=${target}&dt=t&q=${encodeURIComponent(text)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return '';
    const data = await r.json();
    return (data?.[0] || []).map(part => part?.[0] || '').join('').trim();
  } catch { return ''; } finally { clearTimeout(timer); }
}

async function myMemoryTranslate(text, target, source = 'ja') {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(source || 'ja')}%7C${target}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return '';
    const data = await r.json();
    return String(data?.responseData?.translatedText || '').trim();
  } catch { return ''; } finally { clearTimeout(timer); }
}

export async function translateShortText(text, target = 'ar', sourceLang = 'ja') {
  const source = String(text || '').trim();
  if (!source) return '';
  const lang = target === 'en' ? 'en' : 'ar';
  const from = sourceLang === 'ar' || sourceLang === 'en' || sourceLang === 'ja' ? sourceLang : 'auto';
  const key = keyOf(lang, `${from}\u0001${source}`);
  if (cache.has(key)) return cache.get(key);
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    let translated = await googleTranslate(source, lang, from);
    if (!translated) translated = await myMemoryTranslate(source, lang, from === 'auto' ? 'ja' : from);
    // A failed request is not remembered, so the next look can succeed.
    if (translated) cache.set(key, translated);
    return translated || source;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

const BATCH_MARK = '\n<<<ZORD_SUB>>>\n';

/**
 * Translate a whole subtitle file with one request per ~3,500 characters.
 * Per-cue requests would hammer the endpoint and make a 300-cue episode take
 * minutes; batching keeps the AI track ready while the episode is still
 * buffering. If the service rewrites the separator, the caller gets a smaller
 * map and the pack falls back to the original text for those cues.
 */
export async function translateSubtitleTexts(texts, target = 'en', sourceLang = 'ar', onProgress = null) {
  const unique = [...new Set((texts || []).map((text) => String(text || '').trim()).filter(Boolean))];
  const out = new Map();
  if (!unique.length) return out;
  const chunks = [];
  let current = [];
  let size = 0;
  for (const text of unique) {
    const add = text.length + BATCH_MARK.length;
    if (current.length && size + add > 3500) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(text);
    size += add;
  }
  if (current.length) chunks.push(current);
  let done = 0;
  const worker = async () => {
    while (chunks.length) {
      const chunk = chunks.shift();
      const joined = chunk.join(BATCH_MARK);
      let translated = await googleTranslate(joined, target, sourceLang);
      if (!translated) translated = await myMemoryTranslate(joined, target, sourceLang);
      const parts = String(translated || '').split(/<<<\s*ZORD_SUB\s*>>>/i).map((part) => part.trim());
      if (parts.length === chunk.length) {
        chunk.forEach((text, index) => out.set(text, parts[index] || text));
      } else if (parts.length > 1 && parts.length === chunk.length + 1 && !parts[0]) {
        // Some providers prepend a newline to the first segment.
        chunk.forEach((text, index) => out.set(text, parts[index + 1] || text));
      }
      // A rewritten batch is reported as incomplete (not as original text),
      // so the pack builder never labels an untranslated track as English.
      done += chunk.length;
      onProgress?.(done, unique.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, chunks.length) }, worker));
  return out;
}

/**
 * Translate the lines of one frame with a single request: many small ones at
 * once get refused. Lines that come back out of step are asked for one by one.
 */
export async function translateFrameLines(texts, target = 'ar', sourceLang = 'ja') {
  const from = ['ar', 'en', 'ja'].includes(sourceLang) ? sourceLang : 'auto';
  const unique = [...new Set((texts || []).map((t) => String(t || '').trim()).filter(Boolean))];
  const keyFor = (text) => keyOf(target, `${from}\u0001${text}`);
  for (const wait of [0, 500, 1300]) {
    const missing = unique.filter((text) => !cache.has(keyFor(text)));
    if (!missing.length) break;
    if (wait) await new Promise((resolve) => { setTimeout(resolve, wait); });
    const parts = (await googleTranslate(missing.join('\n'), target, from)).split('\n').map((part) => part.trim());
    if (parts.length === missing.length) missing.forEach((text, i) => { if (parts[i]) cache.set(keyFor(text), parts[i]); });
    else if (parts[0]) break; // answered, but out of step
  }
  const out = new Map();
  await Promise.all(unique.map(async (text) => out.set(text, cache.get(keyFor(text)) || await translateShortText(text, target, from))));
  return out;
}

export async function translateShortTexts(texts, target = 'ar', onProgress = null, sourceLang = 'ja') {
  const unique = [...new Set((texts || []).map(t => String(t || '').trim()).filter(Boolean))];
  const out = new Map();
  let done = 0;
  const queue = [...unique];
  const worker = async () => {
    while (queue.length) {
      const text = queue.shift();
      out.set(text, await translateShortText(text, target, sourceLang));
      done += 1;
      onProgress?.(done, unique.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, unique.length) }, worker));
  return out;
}

export function clearShortTextCache() {
  cache.clear();
  inflight.clear();
}
