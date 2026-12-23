/**
 * episodeReleaseGate — publication and completion rules for episodes.
 *
 * An episode is publishable only when the player has evidence for all three
 * viewing modes: RAW, Arabic, and English. Soft Arabic/English tracks can be
 * produced by the AI pack builder; a single hardcoded language cannot satisfy
 * the other language, so such a stream remains "not ready" for publication.
 *
 * A series is complete only when every episode number is publishable; the last
 * aired episode alone is never enough.
 */

export const RELEASE_MODES = Object.freeze(['raw', 'ar', 'en']);

export function episodePackReady(pack) {
  return Boolean(pack?.complete && pack?.availability?.raw && pack?.availability?.ar && pack?.availability?.en);
}

export function episodePublicationState(pack) {
  const availability = pack?.availability || {};
  const missing = RELEASE_MODES.filter((mode) => availability[mode] !== true);
  return {
    ready: missing.length === 0,
    missing,
    hardcoded: pack?.hardcoded?.lang || '',
    generated: Array.isArray(pack?.generated) ? pack.generated : [],
    state: missing.length === 0 ? 'ready' : availability.raw ? 'preparing' : 'blocked',
  };
}

/**
 * @param {{total:number, packs:Record<string|number, any>}} value
 */
export function seriesCompletion({ total = 0, packs = {} } = {}) {
  const count = Math.max(0, Number(total) || 0);
  const ready = [];
  const missing = [];
  for (let n = 1; n <= count; n += 1) {
    if (episodePackReady(packs[n] || packs[String(n)])) ready.push(n);
    else missing.push(n);
  }
  return {
    complete: count > 0 && missing.length === 0,
    total: count,
    ready: ready.length,
    missing,
    label: missing.length === 0 ? 'complete' : missing.length === count ? 'pending' : 'partial',
  };
}

export function releaseStateText(pack, lang = 'ar') {
  const state = episodePublicationState(pack);
  if (state.ready) return lang === 'en' ? 'RAW + AR + EN ready' : 'جاهز: RAW + AR + EN';
  const missing = state.missing.map((mode) => mode.toUpperCase()).join(', ');
  return lang === 'en' ? `Waiting for ${missing}` : `بانتظار ${missing}`;
}
