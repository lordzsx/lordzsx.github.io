// Minimal Gemini client: retries, model fallback and one clear quota error.
const MODELS = (process.env.AGENT_MODELS || 'gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite').split(',');
const TIMEOUT = 90_000;
const MAX_FAILURES = 3; // over the whole job: a busy model must not eat the job's time
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class QuotaError extends Error {}

let current = 0;
let failures = 0;
const author = new WeakMap(); // part -> the model that signed it

/** A thought signature only means something to its own model; others get Google's documented placeholder. */
export function portable(contents, model) {
  return contents.map((content) => ({
    ...content,
    parts: content.parts.map((part) => (part.thoughtSignature && author.get(part) !== model
      ? { ...part, thoughtSignature: 'skip_thought_signature_validator' } : part)),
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
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: portable(contents, model),
          ...(tools ? { tools: [{ functionDeclarations: tools }], toolConfig: { functionCallingConfig: { mode: 'ANY' } } } : {}),
          generationConfig: { maxOutputTokens: maxTokens, ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}) },
        }),
      });
      if (response.ok) {
        const candidate = (await response.json())?.candidates?.[0];
        if (candidate?.content?.parts?.length) {
          for (const part of candidate.content.parts) author.set(part, model);
          console.log(`model ${model}: ok in ${Math.round((Date.now() - started) / 1000)}s`);
          return candidate.content;
        }
        last = `empty_${candidate?.finishReason || 'reply'}`;
      } else {
        last = `http_${response.status}`;
        const detail = (await response.text()).slice(0, 4000).replace(/\s+/g, ' ');
        if (response.status === 429) { quota = true; delay = 35_000; last += ` ${/"quotaId":\s*"([^"]+)"/.exec(detail)?.[1] || ''}`; }
        else if (response.status < 500) { giveUp = true; last += ` ${detail.slice(0, 300)}`; } // another try cannot help
      }
    } catch (e) { last = e?.name === 'TimeoutError' ? 'timeout' : 'network'; }
    console.log(`model ${model}: ${last} after ${Math.round((Date.now() - started) / 1000)}s`);
    failures += 1;
    if (giveUp || failures >= MAX_FAILURES) { current += 1; failures = 0; } else await pause(delay);
  }
  current = 0;
  if (quota) throw new QuotaError(last);
  throw new Error(`model_unavailable:${last.split(' ')[0]}`);
}
