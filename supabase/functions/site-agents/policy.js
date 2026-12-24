// Pure rules of the site-agents function, kept apart so they can be tested
// with node --test (.github/agents/agents.test.mjs).

export const ROSTER = {
  'media-agent': { ar: 'وكيل المشغل', scope: 'video player, episodes, subtitles' },
  'manga-agent': { ar: 'وكيل القارئ', scope: 'manga reader, chapters, page translation' },
  'catalog-agent': { ar: 'وكيل البحث والمصادر', scope: 'search, discover, latest, sources' },
  'data-agent': { ar: 'وكيل المكتبة والبيانات', scope: 'library, sync, local storage' },
  'auth-agent': { ar: 'وكيل الحسابات', scope: 'login, profile, account pages' },
  'release-agent': { ar: 'وكيل التحديثات', scope: 'loading, service worker, updates' },
  'frontend-agent': { ar: 'وكيل الواجهة', scope: 'design, layout, navigation, texts, everything else' },
};

export const isAgent = (id) => Object.prototype.hasOwnProperty.call(ROSTER, String(id));

/** Admin, super admin or owner. Moderators carry role = 'admin' but are below that line. */
export function isManager(profile) {
  if (!profile || profile.suspended) return false;
  if (['admin', 'super_admin', 'owner'].includes(profile.admin_role)) return true;
  return profile.role === 'admin' && (!profile.admin_role || profile.admin_role === 'user');
}

export function isSafeRepoPath(path) {
  return typeof path === 'string' && path.length < 200
    && /^src\/[A-Za-z0-9_@./-]+$/.test(path)
    && !path.split('/').some((part) => part === '' || part === '.' || part === '..');
}

/** One line, no control characters, bounded. */
export function clean(value, max) {
  // eslint-disable-next-line no-control-regex
  return String(value ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** The token must come from our own workflow file, on main, never from a fork or a pull request. */
export function runnerClaimsOk(claims, repo, workflow) {
  return claims?.repository === repo
    && claims.ref === 'refs/heads/main'
    && claims.workflow_ref === `${repo}/.github/workflows/${workflow}@refs/heads/main`
    && ['schedule', 'workflow_dispatch', 'push'].includes(claims.event_name)
    && !!claims.run_id;
}

const MAX_ATTEMPTS = 3;

/** Turn what the workflow reports into the job's next row and an optional team message. */
export function finishPatch(job, body, now = Date.now()) {
  const done = { stage: null, finished_at: new Date(now).toISOString(), error: null };
  const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 2000) : job.summary;
  const again = (error, feedback, minutes, attempts = job.attempts) => ({
    row: { status: 'queued', stage: null, error, feedback, attempts, not_before: new Date(now + minutes * 60_000).toISOString() },
  });
  switch (body.outcome) {
    case 'published':
      if (!/^[0-9a-f]{40}$/.test(String(body.commit_sha))) return null;
      return { row: { ...done, status: 'published', commit_sha: body.commit_sha, summary }, message: `نُشر: ${job.title}${summary ? `\n${summary}` : ''}` };
    case 'review':
      return { row: { ...done, finished_at: null, status: 'review', summary }, message: `جاهز وينتظر موافقتك قبل النشر: ${job.title}${summary ? `\n${summary}` : ''}` };
    case 'answered':
      return { row: { ...done, status: 'answered', summary }, message: `${job.title}\n${summary || 'لا يحتاج إلى تغيير في ملفات الموقع.'}` };
    case 'busy': // Google's models are overloaded
    case 'quota': // the free AI limit: wait, and do not count it as a failed try
      if (now - new Date(job.created_at).getTime() > 2 * 86_400_000) {
        return { row: { ...done, status: 'failed', error: 'ai_quota' }, message: `توقفت المهمة لأن خدمة الذكاء الاصطناعي المجانية لم تتوفر ليومين: ${job.title}` };
      }
      return again(body.outcome === 'busy' ? 'ai_busy' : 'ai_quota', job.feedback, body.outcome === 'busy' ? 10 : 60, Math.max(0, job.attempts - 1));
    case 'stale': // someone else published meanwhile
      return again('site_changed', job.feedback, 0, Math.max(0, job.attempts - 1));
    case 'failed': {
      const error = clean(body.error, 300) || 'failed';
      if (job.attempts < MAX_ATTEMPTS && body.retry !== false) return again(error, String(body.feedback || error).slice(0, 4000), 0);
      return { row: { ...done, status: 'failed', error }, message: `لم ينجح الإصلاح ولم يتغير شيء في الموقع: ${job.title}` };
    }
    default:
      return null;
  }
}

// ── admin actions an agent may prepare ─────────────────────────────────────
// The agent only prepares. A manager confirms, and everything is checked again
// at that moment against the confirming manager's own rank.
const RANK = { owner: 4, super_admin: 3, admin: 2, moderator: 1, user: 0 };
const VIEW_PERMISSIONS = ['users.view', 'analytics.view', 'audit.view'];
const ACTION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function rankOf(profile) {
  const role = profile?.admin_role || 'user';
  if (role === 'user' && profile?.role === 'admin') return RANK.admin;
  return Object.prototype.hasOwnProperty.call(RANK, role) ? RANK[role] : 0;
}
export const canManage = (actor, target) => isManager(actor) && !!target && actor.id !== target.id && rankOf(actor) > rankOf(target);

/** Clean values for one action, or null when they make no sense. */
export function checkAction(type, input) {
  const p = input && typeof input === 'object' ? input : {};
  const id = (v) => (ACTION_ID.test(String(v || '')) ? String(v) : null);
  switch (type) {
    case 'set_role':
      return id(p.user_id) && ['super_admin', 'admin', 'moderator', 'user'].includes(p.role) ? { user_id: p.user_id, role: p.role } : null;
    case 'suspend_user':
    case 'unsuspend_user':
      return id(p.user_id) ? { user_id: p.user_id } : null;
    case 'review_request':
      return /^[A-Za-z0-9_-]{1,64}$/.test(String(p.request_id || '')) && typeof p.approve === 'boolean' ? { request_id: String(p.request_id), approve: p.approve } : null;
    case 'incident_status':
      return /^[A-Za-z0-9_-]{1,64}$/.test(String(p.fingerprint || '')) && ['open', 'acknowledged', 'resolved', 'ignored'].includes(p.status) ? { fingerprint: p.fingerprint, status: p.status } : null;
    case 'announce': {
      const title = clean(p.title, 180);
      const lines = (Array.isArray(p.lines) ? p.lines : []).map((l) => clean(l, 300)).filter(Boolean).slice(0, 15);
      const channels = [...new Set(Array.isArray(p.channels) ? p.channels : [])].filter((c) => ['telegram', 'discord', 'whatsapp'].includes(c));
      return title && channels.length && ['update', 'news', 'problem', 'fixed'].includes(p.kind) ? { kind: p.kind, title, lines, channels } : null;
    }
    case 'team_settings': {
      const next = {};
      for (const k of ['auto_fix', 'auto_publish']) if (typeof p[k] === 'boolean') next[k] = p[k];
      if (Number.isInteger(p.daily_limit) && p.daily_limit >= 0 && p.daily_limit <= 50) next.daily_limit = p.daily_limit;
      return Object.keys(next).length ? next : null;
    }
    default:
      return null;
  }
}

const roleRow = (role) => ({ admin_role: role, role: RANK[role] >= RANK.admin ? 'admin' : 'user' });

/** The profile change an action makes, or null when this manager may not make it. */
export function profileChange(type, params, actor, target, request = null) {
  if (!canManage(actor, target)) return null;
  if (type === 'suspend_user') return { suspended: true };
  if (type === 'unsuspend_user') return { suspended: false };
  const role = type === 'set_role' ? params.role : request?.requested_role;
  if (role) return Object.prototype.hasOwnProperty.call(RANK, role) && RANK[role] < rankOf(actor) ? roleRow(role) : null;
  if (type !== 'review_request' || !VIEW_PERMISSIONS.includes(request?.requested_permission)) return null;
  const permissions = [...new Set([...(target.permissions || []), request.requested_permission])];
  return rankOf(target) === 0 ? { permissions, ...roleRow('moderator') } : { permissions };
}

/** Enough to recognise an address in a chat, without handing it to the AI service. */
export function maskEmail(email) {
  const [name, host] = String(email || '').split('@');
  return host ? `${name.slice(0, 2)}***@${host}` : '';
}
