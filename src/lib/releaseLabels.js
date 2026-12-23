/**
 * releaseLabels.js — the special text shown on some chapters/episodes:
 * "Prologue", "Trailer", "Season 3 finale", "Series finale", …
 *
 * The pure rules live in releaseLabelsCore.js so they can be unit tested. This
 * module only adds the AniList season lookup, which needs the work bundle.
 */

import { getWorkBundle } from './anilistWork.js';
import { seasonNumberFromTitles } from './releaseLabelsCore.js';

export * from './releaseLabelsCore.js';

/**
 * Season number for an anime. Uses an explicit "Season N" in the title first;
 * otherwise walks the PREQUEL chain (max 12 hops, cached by getWorkBundle) so
 * season 3 is not mislabeled as season 2 just because its immediate prequel
 * title has no season marker.
 */
export async function resolveSeasonNumber(bundle) {
  if (!bundle) return null;
  const direct = seasonNumberFromTitles([bundle.title?.english, bundle.title?.romaji, bundle.title?.native]);
  if (direct) return direct;

  let count = 0;
  let cur = bundle;
  const seen = new Set([bundle.id]);
  while (cur && count < 12) {
    const prequels = (cur.relations?.edges || []).filter(
      (e) => e?.relationType === 'PREQUEL'
        && e?.node?.type === 'ANIME'
        && ['TV', 'ONA', 'TV_SHORT'].includes(e.node.format),
    );
    if (!prequels.length) break;

    const explicit = prequels
      .map((e) => seasonNumberFromTitles([e.node.title?.english, e.node.title?.romaji]))
      .filter(Boolean);
    if (explicit.length) return Math.max(...explicit) + 1;

    const next = prequels[0].node;
    if (!next.idMal || seen.has(next.id)) break;
    seen.add(next.id);
    cur = await getWorkBundle('anime', next.idMal).catch(() => null);
    if (!cur) break;
    count += 1;
  }
  return count ? count + 1 : null;
}
