/**
 * Device-local evidence of what the player actually resolved for an episode.
 * The detail page can therefore show "RAW + AR + EN" without resolving every
 * episode again. It is deliberately small: availability flags and timestamps
 * only, never subtitle text.
 */

const KEY = 'zord_episode_packs_v1';
export const PACKS_EVENT = 'zord-episode-packs';
const TTL = 12 * 60 * 60 * 1000;

const read = () => {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
};

const write = (data) => {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* optional */ }
};

const workId = (work) => String(work ?? '');

export function recordEpisodePack(work, episode, pack) {
  if (work == null || episode == null || !pack) return;
  const all = read();
  const key = workId(work);
  const row = all[key] || {};
  row[String(episode)] = {
    availability: pack.availability || {},
    complete: pack.complete === true,
    hardcoded: pack.hardcoded?.lang || '',
    generated: Array.isArray(pack.generated) ? pack.generated : [],
    at: Date.now(),
  };
  all[key] = row;
  // prune stale works opportunistically
  const now = Date.now();
  for (const id of Object.keys(all)) {
    const entries = all[id] || {};
    let newest = 0;
    for (const n of Object.keys(entries)) newest = Math.max(newest, entries[n]?.at || 0);
    if (newest && now - newest > TTL) delete all[id];
  }
  write(all);
  try { window.dispatchEvent(new CustomEvent(PACKS_EVENT, { detail: { work: key, episode } })); } catch { /* server */ }
}

export function getEpisodePack(work, episode) {
  const row = read()[workId(work)] || {};
  const item = row[String(episode)];
  if (!item || Date.now() - (item.at || 0) > TTL) return null;
  return item;
}

export function getWorkPacks(work) {
  const row = read()[workId(work)] || {};
  const now = Date.now();
  const out = {};
  for (const [episode, item] of Object.entries(row)) {
    if (item?.at && now - item.at <= TTL) out[episode] = item;
  }
  return out;
}

export const EPISODE_PACK_KEY = KEY;
export const EPISODE_PACK_TTL = TTL;
