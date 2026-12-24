// Minimal Gemini client: retries, model fallback and one clear quota error.
// Free quotas are per model and small (about 20 requests a day for Flash), so the
// list is long. The Lite and 3.5 models are left out on purpose: Nova and the
// translators live on them, and this team must not use up their share.
// Gemma comes last: weaker, but its daily quota is large.
const LIST = (process.env.AGENT_MODELS || 'gemini-helium,gemini-3.8-flash,gemini-3.6-flash,gemini-4-hydrogen,gemma-4-31b-it').split(',');
/** Teams that work at the same time start on different models, so they do not wait for one another's quota. */
export function order(list, slot) {
  const shift = (Math.max(1, Number(slot) || 1) - 1) % (list.length - 1 || 1);
  const strong = list.slice(0, -1);
  return [...strong.slice(shift), ...strong.slice(0, shift), list[list.length - 1]];
}
const MODELS = order(LIST, process.env.SLOT);
const TIMEOUT = 60_000; // Gemma, the last one, is slower and gets twice that
const MAX_FAILURES = 2; // per model over the whole job: a busy model must not eat the job's time
const LAST_FAILURES = 12; // nothing comes after the last model, so it gets more patience
const MAX_PAUSES = 8; // waits for a per-minute quota to refill
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let key = process.env.GEMINI_API_KEY || '';
/** The team's own key, kept with the site's other secrets. The repository's key stays as the way back if it is refused. */
export function useKey(own) { if (own) key = own; }
const refused = (status, detail) => status === 401 || status === 403 || (status === 400 && /API_KEY_INVALID|API key/i.test(detail));

export class QuotaError extends Error {}

// About how many tokens a conversation may grow to before old readings are dropped.
const ROOM = 30_000;
const GEMMA_ROOM = 11_000; // its per-minute limit refuses anything larger
const size = (contents) => contents.reduce((n, c) => n + c.parts.reduce((m, p) => m + (p.inlineData ? 900 : JSON.stringify(p).length / 3.6), 0), 0);

/**
 * Drop what was read long ago, oldest first, and leave a note in its place. The
 * request, the edits and the last turns stay. This is what keeps a job inside
 * the free limits: every turn sends the whole conversation again.
 */
export function compact(contents, room, keep = 4) {
  let left = size(contents);
  if (left <= room) return contents;
  return contents.map((c, i) => {
    if (left <= room || i === 0 || i >= contents.length - keep || c.role !== 'user') return c;
    const parts = c.parts.map((p) => {
      const r = p.functionResponse;
      if (!r || left <= room || !['read_file', 'search', 'list_files', 'outline'].includes(r.name) || JSON.stringify(r.response).length < 400) return p;
      const short = { ...p, functionResponse: { ...r, response: { note: 'Dropped to save room. Ask again if you still need it.' } } };
      left -= (JSON.stringify(p).length - JSON.stringify(short).length) / 3.6;
      return short;
    });
    return { ...c, parts };
  });
}

let current = 0;
let failures = 0;
let pauses = 0;
const author = new WeakMap(); // part -> the model that signed it

/** A thought signature only means something to its own model; other Gemini models get Google's placeholder, Gemma none. */
export function portable(contents, model) {
  return contents.map((content) => ({
    ...content,
    parts: content.parts.map((part) => {
      if (!part.thoughtSignature || author.get(part) === model) return part;
      const { thoughtSignature: _dropped, ...rest } = part;
      return model.startsWith('gemma') ? rest : { ...rest, thoughtSignature: 'skip_thought_signature_validator' };
    }),
  }));
}

export async function generate({ system, contents, tools, schema, maxTokens = 24000, pause = wait }) {
  let quota = false;
  let last = '';
  while (current < MODELS.length) {
    const model = MODELS[current];
    const started = Date.now();
    let delay = 4000;
    let giveUp = false;
    let counts = true;
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        signal: AbortSignal.timeout(model.startsWith('gemma') ? TIMEOUT * 2 : TIMEOUT),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: portable(compact(contents, model.startsWith('gemma') ? GEMMA_ROOM : ROOM), model),
          ...(tools ? { tools: [{ functionDeclarations: tools }], toolConfig: { functionCallingConfig: { mode: 'ANY' } } } : {}),
          generationConfig: { maxOutputTokens: maxTokens, ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}) },
        }),
      });
      if (response.ok) {
        const body = await response.json();
        const candidate = body?.candidates?.[0];
        if (candidate?.content?.parts?.length) {
          for (const part of candidate.content.parts) author.set(part, model);
          const used = candidate.content.parts.filter((p) => p.functionCall).map((p) => p.functionCall.name).join(',') || 'text';
          console.log(`model ${model}: ${used} in ${Math.round((Date.now() - started) / 1000)}s, ${body.usageMetadata?.promptTokenCount ?? '?'} tokens in`);
          return candidate.content;
        }
        last = `empty_${candidate?.finishReason || 'reply'}`;
      } else {
        last = `http_${response.status}`;
        const detail = (await response.text()).slice(0, 4000).replace(/\s+/g, ' ');
        if (refused(response.status, detail) && process.env.GEMINI_API_KEY && key !== process.env.GEMINI_API_KEY) {
          console.log("the team's own AI key was refused: using the repository's key");
          key = process.env.GEMINI_API_KEY;
          continue;
        }
        if (response.status === 429) {
          quota = true;
          const id = /"quotaId":\s*"([^"]+)"/.exec(detail)?.[1] || '';
          last += ` ${id}`;
          if (/PerMinute/.test(id) && pauses < MAX_PAUSES) { pauses += 1; counts = false; delay = 61_000; } else giveUp = true;
        }
        else if (response.status < 500) { giveUp = true; last += ` ${detail.slice(0, 300)}`; } // another try cannot help
      }
    } catch (e) { last = e?.name === 'TimeoutError' ? 'timeout' : 'network'; }
    console.log(`model ${model}: ${last} after ${Math.round((Date.now() - started) / 1000)}s`);
    // A model that hangs once hangs again: with others left, waiting a second minute is not worth it.
    if (last === 'timeout' && current < MODELS.length - 1) giveUp = true;
    if (counts) failures += 1;
    const limit = current === MODELS.length - 1 ? LAST_FAILURES : MAX_FAILURES;
    if (counts && !giveUp) delay = Math.min(30_000, delay * failures);
    if (giveUp || failures >= limit) { current += 1; failures = 0; } else await pause(delay);
  }
  current = 0;
  if (quota && !/^(http_5|timeout|network)/.test(last)) throw new QuotaError(last);
  throw new Error(`model_unavailable:${last.split(' ')[0]}`);
}
