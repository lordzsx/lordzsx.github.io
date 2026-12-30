// Last job: the only one that can write to the repository. It runs no code from
// the patch; it re-checks it, copies the built files and commits.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { call } from './api.mjs';
import { inspect } from './guard.mjs';

const root = process.cwd();
const dir = process.env.WORK_DIR;
const read = (p) => { try { return fs.readFileSync(path.join(dir, p), 'utf8'); } catch { return ''; } };
const meta = JSON.parse(read('change/meta.json'));
const git = (args, input) => execFileSync('git', args, { cwd: root, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
const finish = async (outcome, body = {}) => {
  const r = await call('finish', { job_id: meta.job_id, outcome, ...body });
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `more=${!!r.more}\n`);
  console.log(`result: ${outcome}`);
  process.exit(0);
};

if (process.env.CHECK_RESULT !== 'success') {
  // The end of each log says what failed.
  const log = ['build', 'lint', 'tests', 'verify'].map((n) => [n, read(`logs/${n}.log`).trim().slice(-1300)]).filter(([, t]) => t).map(([n, t]) => `## ${n}\n${t}`).join('\n').slice(0, 5000) || 'The checks did not finish.';
  await finish('failed', { error: 'checks_failed', feedback: `The build, lint, tests or browser check failed:\n${log}`, retry: !meta.approved });
}
if (meta.decision !== 'publish') await finish('review');

const patch = read('change/patch.diff');
const check = inspect(patch);
if (check.errors.length) await finish('failed', { error: check.errors[0], retry: false });

// Built files belong to one exact source. If anything but data moved, start over.
git(['fetch', '-q', '--depth=50', 'origin', 'main']);
const moved = git(['diff', '--name-only', '--no-renames', meta.base, 'origin/main']).split('\n').filter((f) => f && !/^(data|news|discover)\/|^sitemap\.xml$/.test(f));
if (moved.length) await finish('stale');
git(['checkout', '-q', '--detach', 'origin/main']);
git(['apply', '--index', '-'], patch);

const built = path.join(dir, 'site');
const plain = (p) => fs.lstatSync(p).isFile();
// Every root page points at this build's assets, so they all move together.
// Only pages already in the repository: a job cannot add a new one.
const pages = git(['ls-files', '--', ':(glob)*.html']).split('\n').filter((f) => f && f !== 'index.source.html');
const published = [...new Set(['index.html', '404.html', 'version.json', ...pages])];
for (const f of published) {
  if (!plain(path.join(built, f))) await finish('failed', { error: 'bad_build', retry: false });
  fs.copyFileSync(path.join(built, f), path.join(root, f));
}
fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
for (const f of fs.readdirSync(path.join(built, 'assets'))) {
  const from = path.join(built, 'assets', f);
  if (!/^[A-Za-z0-9_.-]+$/.test(f) || !plain(from)) await finish('failed', { error: 'bad_build', retry: false });
  fs.copyFileSync(from, path.join(root, 'assets', f));
}
git(['add', '--sparse', ...published, 'assets']);
const title = String(meta.title).replace(/[\r\n@<>]+/g, ' ').slice(0, 90);
git(['-c', 'user.name=My Zord Agents', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-q', '-F', '-'], `fix(agents): ${title}\n\nJob: ${meta.job_id}\n`);
const sha = git(['rev-parse', 'HEAD']).trim();
try { git(['push', '-q', 'origin', 'HEAD:refs/heads/main']); } catch { await finish('stale'); }
await finish('published', { commit_sha: sha });
