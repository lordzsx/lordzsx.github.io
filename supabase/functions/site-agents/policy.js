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
  const done = { stage: null, finished_at: new Date(now).toISOString(), error: null, rebase: false, progress: null };
  const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 2000) : job.summary;
  const again = (error, feedback, minutes, attempts = job.attempts) => ({
    row: { status: 'queued', stage: null, error, feedback, attempts, rebase: false, not_before: new Date(now + minutes * 60_000).toISOString() },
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
    {
      const wait = again(body.outcome === 'busy' ? 'ai_busy' : 'ai_quota', job.feedback, body.outcome === 'busy' ? 10 : 60, Math.max(0, job.attempts - 1));
      // Unfinished edits and notes stay with the job: the next try continues from them.
      if (typeof body.progress === 'string' && body.progress) Object.assign(wait.row, { progress: body.progress.slice(0, 12_000), patch: typeof body.patch === 'string' && body.patch ? body.patch.slice(0, 200_000) : null });
      return wait;
    }
    case 'stale': { // someone else published meanwhile: the reviewed change only has to be moved over
      const next = again('site_changed', job.feedback, 0, Math.max(0, job.attempts - 1));
      next.row.rebase = !!job.patch && !job.approved_by;
      return next;
    }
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

// ── skills ─────────────────────────────────────────────────────────────────
/** Arabic and English text in one comparable form. */
export function plain(text) {
  return ` ${String(text || '').toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
}

/** The skills that fit a request: named ones first, then by how many of their trigger words appear. */
export function pickSkills(text, skills, { wanted = [], limit = 3 } = {}) {
  const hay = plain(text);
  const asked = new Set((Array.isArray(wanted) ? wanted : []).map(String));
  return skills.map((skill) => {
    let score = asked.has(skill.name) ? 100 : 0;
    for (const trigger of new Set((skill.triggers || []).map(plain))) {
      const word = trigger.trim();
      if (word.length < 2) continue;
      // Arabic words carry prefixes (ال، و، ب، لل) and suffixes, so a longer word may match inside.
      if (hay.includes(` ${word} `)) score += word.includes(' ') ? 4 : 3;
      else if (/[\u0600-\u06ff]/.test(word) && word.length >= 3 && new RegExp(` (?:و|ف)?(?:ال|لل|بال|كال|ب|ل|ك)?${word}(?:ه|ها|هم|ي|ات|ين|ان|ك|نا)? `, 'u').test(hay)) score += 2;
    }
    return { skill, score };
  }).filter((x) => x.score > 1).sort((a, b) => b.score - a.score || (a.skill.name < b.skill.name ? -1 : 1)).slice(0, limit).map((x) => x.skill);
}

const owned = (skill, agent) => (skill.agents || []).includes(agent);
const leadOnly = (skill) => (skill.agents || []).length > 0 && skill.agents.every((a) => a === 'lead');

/**
 * What one team member starts with, without anyone naming a skill: the skills of
 * its own section, then those the request calls for. `library` is the rest, by
 * name and purpose, so it can open what turns out to fit while it works.
 */
export function teamSkills(agent, text, skills, { wanted = [], limit = 3 } = {}) {
  const mine = skills.filter((s) => (agent === 'lead' ? owned(s, 'lead') : !leadOnly(s)));
  // The lead has several skills of its own, most of them for one kind of request only.
  const always = mine.filter((s) => owned(s, agent) && (agent !== 'lead' || !s.triggers?.length)).slice(0, 3);
  const picked = pickSkills(text, mine.filter((s) => !always.includes(s)), { wanted, limit });
  const used = [...always, ...picked];
  return { used, library: mine.filter((s) => !used.includes(s)) };
}

/** Skills a run says it opened, added to the job's list. Unknown names are dropped. */
export function addSkills(current, opened, skills) {
  const known = new Set(skills.map((s) => s.name));
  return [...new Set([...(current || []), ...(Array.isArray(opened) ? opened : []).map(String).filter((n) => known.has(n))])].slice(0, 12);
}

const slug = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** Clean values of a skill an admin or the lead wrote, or null. */
export function checkSkill(input) {
  const content = String(input?.content || '').replace(/\r\n/g, '\n').trim();
  const title = clean(input?.title || input?.name, 80);
  const name = slug(input?.name) || slug(input?.title);
  const description = clean(input?.description, 400);
  if (name.length < 2 || !title || !description || content.length < 20 || content.length > 24_000) return null;
  const triggers = [...new Set((Array.isArray(input?.triggers) ? input.triggers : []).map((t) => clean(t, 40)).filter((t) => t.length > 1))].slice(0, 40);
  // Left out means unchanged, so an older page cannot wipe it.
  const agents = Array.isArray(input?.agents) ? { agents: [...new Set(input.agents.map(String).filter((a) => a === 'lead' || isAgent(a)))] } : {};
  return { name, title, description, content, triggers, ...agents };
}

/** A SKILL.md file: YAML front matter with name and description, then the text. */
export function parseSkill(text) {
  const m = /^\ufeff?---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(String(text || ''));
  if (!m) return null;
  const lines = m[1].split(/\r?\n/);
  const field = (key) => {
    const i = lines.findIndex((l) => l.startsWith(`${key}:`));
    if (i < 0) return '';
    let value = lines[i].slice(key.length + 1).trim();
    if (!value || /^[>|][+-]?$/.test(value)) {
      value = '';
      for (let j = i + 1; j < lines.length && /^\s+/.test(lines[j]); j += 1) value += ` ${lines[j].trim()}`;
    }
    return value.trim().replace(/^(["'])([\s\S]*)\1$/, '$2');
  };
  const name = field('name');
  const description = field('description').slice(0, 400);
  // No trigger list in that format, so the name and the first long words of the description stand in.
  const common = new Set(['when', 'with', 'this', 'that', 'from', 'your', 'user', 'users', 'uses', 'using', 'skill', 'into', 'should', 'wants', 'asks', 'claude', 'files', 'file', 'code', 'help', 'helps', 'make', 'create', 'whenever', 'also', 'such', 'other', 'them', 'they', 'existing', 'building']);
  const words = `${name} ${description}`.toLowerCase().match(/[a-z]{4,}/g) || [];
  return checkSkill({ name, title: name, description, content: m[2], triggers: [...new Set(words.filter((w) => !common.has(w)))].slice(0, 14) });
}

/** Only public GitHub repositories. Returns one raw file, or a folder to look through. */
export function skillSource(url) {
  let u;
  try { u = new URL(String(url || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const parts = u.pathname.split('/').filter(Boolean);
  if (parts.some((p) => !/^[A-Za-z0-9_.-]+$/.test(p) || p === '..' || p === '.') || parts.length < 2) return null;
  const [owner, repo, kind, ref, ...rest] = parts;
  if (u.hostname === 'raw.githubusercontent.com' && parts.length > 3) return { file: u.origin + u.pathname };
  if (u.hostname !== 'github.com') return null;
  const clean_ = repo.replace(/\.git$/, '');
  if (kind === 'blob' && rest.length) return { file: `https://raw.githubusercontent.com/${owner}/${clean_}/${ref}/${rest.join('/')}` };
  if (!kind || (kind === 'tree' && ref)) return { owner, repo: clean_, ref: ref || 'HEAD', folder: rest.join('/') };
  return null;
}

// ── connectors ─────────────────────────────────────────────────────────────
/** A public https address. No ports, no IP numbers, no internal names. */
export function connectorUrl(value) {
  let u;
  try { u = new URL(String(value || '').trim()); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.port || u.username || u.password || u.href.length > 300) return null;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || !/\.[a-z]{2,}$/.test(host)) return null;
  if (/(^|\.)(localhost|local|internal|localdomain|home|lan|arpa|nip\.io|sslip\.io|localtest\.me|supabase\.co|supabase\.in|supabase\.net)$/.test(host)) return null;
  return u.href;
}
/** By default a connector may only look things up. */
export const connectorToolAllowed = (connector, tool) => {
  const found = (connector?.tools || []).find((t) => t.name === tool);
  return !!found && !!connector.enabled && (!connector.read_only || found.read === true);
};

// ── files ──────────────────────────────────────────────────────────────────
const FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/markdown', 'text/csv', 'application/json'];
/** Files the browser uploaded to this admin's own private folder. */
export function checkAttachments(list, userId) {
  return (Array.isArray(list) ? list : []).slice(0, 5).filter((a) => a && FILE_TYPES.includes(a.type)
    && new RegExp(`^${userId}/[A-Za-z0-9-]{8,60}\\.[a-z0-9]{2,5}$`).test(String(a.path)))
    .map((a) => ({ path: a.path, name: clean(a.name, 100) || 'file', type: a.type }));
}

// ── daily inspection ───────────────────────────────────────────────────────
const FINDING = ['crash', 'blank', 'missing_part', 'sideways_scroll', 'slow', 'broken_images'];
const FIXABLE = ['crash', 'blank', 'sideways_scroll'];
/** What the inspection reports, reduced to known sections, kinds and lengths. */
export function checkResults(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter((r) => r && isAgent(r.section) && !seen.has(r.section) && seen.add(r.section)).map((r) => ({
    section: r.section,
    pages: Math.max(0, Math.min(50, Number(r.pages) || 0)),
    findings: (Array.isArray(r.findings) ? r.findings : []).filter((f) => FINDING.includes(f?.kind)).slice(0, 12)
      .map((f) => ({ kind: f.kind, page: clean(f.page, 80), view: f.view === 'desktop' ? 'desktop' : 'phone', detail: clean(f.detail, 300) })),
  }));
}
export const isFixable = (finding) => FIXABLE.includes(finding.kind);
/** The same finding gets the same mark every day, so it is sent once. */
export function findingMark(section, f) {
  let h = 2166136261;
  for (const c of `${section}|${f.kind}|${f.page}|${f.view}|${f.kind === 'crash' ? f.detail : ''}`) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return `check-${(h >>> 0).toString(36)}`;
}
