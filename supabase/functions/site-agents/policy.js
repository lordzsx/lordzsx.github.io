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
