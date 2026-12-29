/** Continue entries whose latest release is ahead of where you are. */
export function newForYou(entries, latestFor, limit = 12) {
  return entries
    .map((entry) => {
      const behind = Math.floor(Number(latestFor(entry.type, entry.malId)) - Number(entry.number));
      return behind > 0 ? { ...entry, behind } : null;
    })
    .filter(Boolean)
    .slice(0, limit);
}
