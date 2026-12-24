// Minimal Gemini client: retries, model fallback and one clear quota error.
const MODELS = (process.env.AGENT_MODELS || 'gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite').split(',');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class QuotaError extends Error {}

let current = 0; // stay on the model that answered: thought signatures belong to it

export async function generate({ system, contents, tools, schema, maxTokens = 24000 }) {
  let quota = false;
  let last = '';
  for (; current < MODELS.length; current += 1) {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      let response;
      try {
        response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELS[current]}:generateContent`, {
          method: 'POST',
          signal: AbortSignal.timeout(180_000),
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents,
            ...(tools ? { tools: [{ functionDeclarations: tools }], toolConfig: { functionCallingConfig: { mode: 'ANY' } } } : {}),
            generationConfig: { maxOutputTokens: maxTokens, ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}) },
          }),
        });
      } catch { last = 'timeout'; await wait(5000); continue; }
      if (response.ok) {
        const candidate = (await response.json())?.candidates?.[0];
        if (candidate?.content?.parts?.length) return candidate.content;
        last = `empty_${candidate?.finishReason || 'reply'}`;
        await wait(2000);
        continue;
      }
      last = `http_${response.status}`;
      const detail = (await response.text()).slice(0, 300).replace(/\s+/g, ' ');
      console.log(`model ${MODELS[current]}: ${response.status}${response.status === 400 ? ` ${detail}` : ''}`);
      if (response.status === 429) { quota = true; await wait(attempt < 2 ? 35_000 : 1000); continue; }
      if (response.status >= 500) { await wait(8000 * (attempt + 1)); continue; }
      break; // 400, 403, 404: another try with the same model cannot help
    }
  }
  current = 0;
  if (quota) throw new QuotaError(last);
  throw new Error(`model_unavailable:${last}`);
}
