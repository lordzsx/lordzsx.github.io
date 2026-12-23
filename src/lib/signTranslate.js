// Short sign/OCR translation cache. Google's public endpoint is the primary
// route; MyMemory is a no-retry fallback for the odd blocked request.
const cache = new Map();
const inflight = new Map();

const keyOf = (target, text) => `${target}\u0001${text}`;

async function googleTranslate(text, target) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=${target}&dt=t&q=${encodeURIComponent(text)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return '';
    const data = await r.json();
    return (data?.[0] || []).map(part => part?.[0] || '').join('').trim();
  } catch { return ''; } finally { clearTimeout(timer); }
}

async function myMemoryTranslate(text, target) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=ja%7C${target}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return '';
    const data = await r.json();
    return String(data?.responseData?.translatedText || '').trim();
  } catch { return ''; } finally { clearTimeout(timer); }
}

export async function translateShortText(text, target = 'ar') {
  const source = String(text || '').trim();
  if (!source) return '';
  const lang = target === 'en' ? 'en' : 'ar';
  const key = keyOf(lang, source);
  if (cache.has(key)) return cache.get(key);
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    let translated = await googleTranslate(source, lang);
    if (!translated) translated = await myMemoryTranslate(source, lang);
    const out = translated || source;
    cache.set(key, out);
    return out;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export async function translateShortTexts(texts, target = 'ar', onProgress = null) {
  const unique = [...new Set((texts || []).map(t => String(t || '').trim()).filter(Boolean))];
  const out = new Map();
  let done = 0;
  const queue = [...unique];
  const worker = async () => {
    while (queue.length) {
      const text = queue.shift();
      out.set(text, await translateShortText(text, target));
      done += 1;
      onProgress?.(done, unique.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, unique.length) }, worker));
  return out;
}
