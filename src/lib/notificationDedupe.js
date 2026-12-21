/**
 * Keep one notification per work and release type. A newer chapter/episode
 * replaces every older alert for the same work, so the bell never fills with
 * a long history of superseded releases. Non-release messages (news, digest,
 * library changes) are left untouched.
 */
function releaseKey(n) {
  if (!n || (n.type !== 'anime' && n.type !== 'manga')) return null;
  if (n.malId == null || n.number == null || n.number === '') return null;
  return `${n.type}:${String(n.malId)}`;
}

function releaseNumber(n) {
  const v = Number(n?.number);
  return Number.isFinite(v) ? v : null;
}

function createdMs(n) {
  const v = Date.parse(n?.createdAt || '');
  return Number.isFinite(v) ? v : 0;
}

export function dedupeNotifications(list = []) {
  const releases = new Map();
  const other = [];
  for (const n of list) {
    const key = releaseKey(n);
    if (!key) { other.push(n); continue; }
    const current = releases.get(key);
    if (!current) { releases.set(key, n); continue; }
    const nextNumber = releaseNumber(n);
    const currentNumber = releaseNumber(current);
    if (nextNumber == null) continue;
    if (currentNumber == null || nextNumber > currentNumber
      || (nextNumber === currentNumber && createdMs(n) >= createdMs(current))) {
      releases.set(key, n);
    }
  }
  return [...releases.values(), ...other]
    .sort((a, b) => createdMs(b) - createdMs(a));
}
