// Rules of the WhatsApp sender, kept free of I/O so they can be tested.

export const NEWS_PER_DAY = 10;
export const NEWS_GAP_MS = 60 * 60 * 1000;
export const NEWS_MAX_AGE_MS = 12 * 60 * 60 * 1000;
export const ANNOUNCEMENT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const MAX_ATTEMPTS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Lists, farewells and the like, written by scripts/whatsapp/specials.mjs. */
export const SPECIAL_MAX_AGE_MS = 48 * 60 * 60 * 1000;

/**
 * What to send now: every waiting announcement, then at most one other post an
 * hour and ten a day. A slow, steady rhythm is what keeps the number safe.
 * Among the others the most important goes first, then the newest.
 */
export function choosePosts(waiting, othersSentAt = [], now = Date.now()) {
  const usable = waiting.filter((p) => !p.sent_at && (p.attempts || 0) < MAX_ATTEMPTS
    && !(p.expires_at && Date.parse(p.expires_at) <= now));
  const age = (p) => now - Date.parse(p.created_at);
  const announcements = usable
    .filter((p) => p.kind === 'announcement' && age(p) < ANNOUNCEMENT_MAX_AGE_MS)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .slice(0, 3);
  const sent = othersSentAt.map((t) => now - Date.parse(t)).filter((ms) => ms < DAY_MS);
  const allowed = sent.length < NEWS_PER_DAY && !sent.some((ms) => ms < NEWS_GAP_MS);
  const others = !allowed ? [] : usable
    .filter((p) => (p.kind === 'news' && age(p) < NEWS_MAX_AGE_MS) || (p.kind === 'special' && age(p) < SPECIAL_MAX_AGE_MS))
    .sort((a, b) => (b.priority - a.priority) || (Date.parse(b.created_at) - Date.parse(a.created_at)))
    .slice(0, 1);
  return [...announcements, ...others];
}

/** Digits only, with the country code. Accepts +, 00, spaces and Arabic digits. */
export function cleanPhone(value) {
  const digits = String(value ?? '')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/\D/g, '')
    .replace(/^00/, '');
  // Saudi numbers typed the local way.
  const full = /^05\d{8}$/.test(digits) ? `966${digits.slice(1)}` : digits;
  return /^[1-9]\d{8,14}$/.test(full) ? full : '';
}

export function isManager(profile) {
  if (!profile || profile.suspended) return false;
  if (['admin', 'super_admin', 'owner'].includes(profile.admin_role)) return true;
  return profile.role === 'admin' && (!profile.admin_role || profile.admin_role === 'user');
}

/** The GitHub token must come from this repository, this workflow and main. */
export function runnerClaimsOk(claims, repo, workflow) {
  return claims?.repository === repo
    && claims.ref === 'refs/heads/main'
    && claims.workflow_ref === `${repo}/.github/workflows/${workflow}@refs/heads/main`
    && ['schedule', 'workflow_dispatch'].includes(claims.event_name);
}

/** What the admin panel may see. Never the session, the phone or the channel id. */
export function publicStatus(link, counts = {}, now = Date.now()) {
  const waiting = link.status === 'requested' || link.status === 'code';
  // A run that died must not leave the panel waiting forever.
  const stuck = waiting && now - Date.parse(link.requested_at || 0) > 15 * 60 * 1000;
  return {
    status: stuck ? 'failed' : link.status,
    code: !stuck && link.status === 'code' ? link.pairing_code : null,
    role: link.role || null,
    detail: stuck ? 'timeout' : link.detail || null,
    linked_at: link.linked_at || null,
    sent_today: counts.sentToday || 0,
    waiting: counts.waiting || 0,
    last_sent_at: counts.lastSentAt || null,
  };
}
