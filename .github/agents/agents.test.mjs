import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { editable, inspect } from './guard.mjs';
import { makeTools, skillOpener } from './tools.mjs';
import { rank, outline } from './repomap.mjs';
import { compact, order } from './gemini.mjs';
import { canManage, checkAction, clean, finishPatch, maskEmail, profileChange, isAgent, isManager, isSafeRepoPath, runnerClaimsOk, pickSkills, teamSkills, addSkills, checkSkill, parseSkill, skillSource, connectorUrl, connectorToolAllowed, checkAttachments, checkResults, findingMark } from '../../supabase/functions/site-agents/policy.js';

const diff = (file, added, removed = [], head = '') => `diff --git a/${file} b/${file}\n${head}--- a/${file}\n+++ b/${file}\n@@ -1 +1 @@\n${removed.map((l) => `-${l}\n`).join('')}${added.map((l) => `+${l}\n`).join('')}`;

test('only site files are editable', () => {
  for (const p of ['src/App.jsx', 'src/lib/a.js', 'src/index.css', 'sw.js']) assert.ok(editable(p), p);
  for (const p of ['.github/workflows/x.yml', 'package.json', 'vite.config.js', 'scripts/a.mjs', 'supabase/functions/a/index.ts', 'src/../package.json', 'src//a.js', '/etc/passwd', 'assets/a.js', 'index.html', 'src/a.sh']) assert.ok(!editable(p), p);
});

test('a small plain fix passes with no flags', () => {
  const r = inspect(diff('src/pages/News.jsx', ['  const list = rows || [];'], ['  const list = rows;']), { strict: true });
  assert.deepEqual([r.errors, r.flags], [[], []]);
});

test('patches outside the site, renames, links and binaries are refused', () => {
  assert.ok(inspect(diff('package.json', ['x'])).errors.length);
  assert.ok(inspect(diff('src/a.js', ['x'], [], 'new file mode 120000\n')).errors.length);
  assert.ok(inspect('diff --git a/src/a.js b/src/b.js\nsimilarity index 90%\nrename from src/a.js\n').errors.length);
  assert.ok(inspect('diff --git a/src/a.svg b/src/a.svg\nBinary files differ\n').errors.length);
  assert.ok(inspect('').errors.length);
});

test('dangerous code always waits for an admin', () => {
  for (const line of ['eval(x)', 'el.innerHTML = x', 'const c = document.cookie', 'navigator.sendBeacon(u)', "document.createElement('script')", 'supabase.auth.signOut()', 'const a = "\u202e"', 'fetch("https://evil.example/x")']) {
    assert.ok(inspect(diff('src/a.js', [line]), { knownHosts: new Set(['api.jikan.moe']) }).flags.length, line);
  }
  assert.ok(inspect(diff('src/lib/AuthContext.jsx', ['x'])).flags.includes('sensitive_file'));
  assert.ok(inspect(diff('src/components/repair/RepairCenter.jsx', ['x'])).flags.includes('sensitive_file'));
  assert.ok(inspect(diff('src/lib/a.test.js', ['x'], ['y'])).flags.includes('test_changed'));
});

test('work that came from user reports has tighter limits', () => {
  for (const line of ['fetch(url)', "window.open('/x')", 'location.href = x', "localStorage.setItem('a', b)", "const h = '//evil.example'"]) {
    assert.deepEqual(inspect(diff('src/a.js', [line])).flags, [], line);
    assert.ok(inspect(diff('src/a.js', [line]), { strict: true }).flags.length, line);
  }
  const big = Array.from({ length: 130 }, (_, i) => `const v${i} = ${i};`);
  assert.ok(inspect(diff('src/a.js', big), { strict: true }).flags.includes('large_change'));
  assert.ok(!inspect(diff('src/a.js', big)).flags.length);
});

test('added lines that look like headers are still inspected', () => {
  const r = inspect(diff('src/a.js', ['++ eval(x)', 'ok']));
  assert.ok(r.flags.includes('dynamic_code'));
});

test('tools stay inside the site and edit exactly one place', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-'));
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'secret.js'), 'secret');
  fs.writeFileSync(path.join(root, 'src/a.js'), 'one\ntwo\ntwo\n');
  fs.symlinkSync(os.tmpdir(), path.join(root, 'src/out'));
  const t = makeTools(root);
  assert.throws(() => t.read_file({ path: '../secret.js' }));
  assert.throws(() => t.read_file({ path: 'secret.js' }));
  assert.throws(() => t.create_file({ path: 'src/out/x.js', content: 'x' }));
  assert.throws(() => t.replace({ path: 'src/a.js', old_text: 'two', new_text: '3' }));
  t.replace({ path: 'src/a.js', old_text: 'one', new_text: '$& 1' });
  assert.equal(fs.readFileSync(path.join(root, 'src/a.js'), 'utf8'), '$& 1\ntwo\ntwo\n');
  assert.throws(() => t.create_file({ path: 'src/a.js', content: '' }));
  assert.equal(t.search({ text: 'TWO' }).hits.length, 2);
});

test('admin and above, not moderators, suspended or plain users', () => {
  for (const p of [{ admin_role: 'admin' }, { admin_role: 'super_admin' }, { admin_role: 'owner' }, { role: 'admin', admin_role: 'user' }]) assert.ok(isManager(p));
  for (const p of [null, { role: 'user', admin_role: 'user' }, { role: 'admin', admin_role: 'moderator' }, { admin_role: 'owner', suspended: true }]) assert.ok(!isManager(p));
});

test('only this workflow on main counts as the runner', () => {
  const repo = 'lordzsx/lordzsx.github.io';
  const ok = { repository: repo, ref: 'refs/heads/main', workflow_ref: `${repo}/.github/workflows/site-agents.yml@refs/heads/main`, event_name: 'schedule', run_id: '1' };
  assert.ok(runnerClaimsOk(ok, repo, 'site-agents.yml'));
  for (const bad of [{ repository: 'x/y' }, { ref: 'refs/heads/dev' }, { workflow_ref: `${repo}/.github/workflows/other.yml@refs/heads/main` }, { event_name: 'pull_request_target' }, { run_id: '' }]) {
    assert.ok(!runnerClaimsOk({ ...ok, ...bad }, repo, 'site-agents.yml'));
  }
});

test('job outcomes', () => {
  const job = { title: 'T', attempts: 1, summary: 's', feedback: null, created_at: new Date().toISOString() };
  assert.equal(finishPatch(job, { outcome: 'published', commit_sha: 'x' }), null);
  assert.equal(finishPatch(job, { outcome: 'published', commit_sha: 'a'.repeat(40) }).row.status, 'published');
  assert.equal(finishPatch(job, { outcome: 'failed', error: 'e' }).row.status, 'queued');
  assert.equal(finishPatch({ ...job, attempts: 3 }, { outcome: 'failed', error: 'e' }).row.status, 'failed');
  assert.equal(finishPatch(job, { outcome: 'failed', error: 'e', retry: false }).row.status, 'failed');
  assert.equal(finishPatch(job, { outcome: 'quota' }).row.attempts, 0);
  assert.equal(finishPatch(job, { outcome: 'busy' }).row.error, 'ai_busy');
  assert.equal(finishPatch({ ...job, created_at: '2026-01-01' }, { outcome: 'quota' }).row.status, 'failed');
  assert.equal(finishPatch(job, { outcome: 'nope' }), null);
});

test('small helpers', () => {
  assert.ok(isAgent('media-agent') && !isAgent('constructor') && !isAgent('lead'));
  assert.ok(isSafeRepoPath('src/pages/News.jsx') && !isSafeRepoPath('src/../.env') && !isSafeRepoPath('package.json'));
  assert.equal(clean('a\n\u202eb  c', 3), 'a b');
});

test('a busy model is replaced and foreign signatures are swapped', async () => {
  const { generate } = await import('./gemini.mjs');
  const real = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push([url.match(/models\/([^:]+)/)[1], JSON.parse(init.body)]);
    if (seen.length > 1 && seen.length < 4) return new Response('busy', { status: 503 });
    return Response.json({ candidates: [{ content: { parts: [{ functionCall: { name: 'x' }, thoughtSignature: 'sig' }] } }] });
  };
  try {
    const pause = async () => {};
    const first = await generate({ system: 's', contents: [{ role: 'user', parts: [{ text: 'a' }] }], pause });
    const contents = [{ role: 'model', parts: first.parts }];
    await generate({ system: 's', contents, pause });
    assert.equal(seen.length, 4);
    assert.equal(seen[1][1].contents[0].parts[0].thoughtSignature, 'sig');
    assert.notEqual(seen[3][0], seen[1][0]);
    assert.equal(seen[3][1].contents[0].parts[0].thoughtSignature, 'skip_thought_signature_validator');
  } finally { globalThis.fetch = real; }
});

test("the team's own key is used, and a refused one gives way to the repository's", async () => {
  process.env.GEMINI_API_KEY = 'shared';
  const { generate, useKey } = await import('./gemini.mjs?own');
  const real = globalThis.fetch;
  const used = [];
  globalThis.fetch = async (url, init) => {
    used.push(init.headers['x-goog-api-key']);
    if (used.at(-1) === 'own') return Response.json({ error: { details: [{ reason: 'API_KEY_INVALID' }] } }, { status: 400 });
    return Response.json({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] });
  };
  try {
    useKey('');
    useKey('own');
    await generate({ system: 's', contents: [], pause: async () => {} });
    assert.deepEqual(used, ['own', 'shared']);
  } finally { globalThis.fetch = real; delete process.env.GEMINI_API_KEY; }
});

test('prepared admin actions carry only known, complete values', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  assert.deepEqual(checkAction('set_role', { user_id: id, role: 'admin', extra: 1 }), { user_id: id, role: 'admin' });
  for (const bad of [['set_role', { user_id: id, role: 'owner' }], ['set_role', { user_id: 'x&role=eq.a', role: 'admin' }], ['review_request', { request_id: '1' }], ['review_request', { request_id: 'a&b', approve: true }], ['announce', { kind: 'news', title: 'x', channels: ['sms'] }], ['team_settings', { daily_limit: 99 }], ['incident_status', { fingerprint: 'a', status: 'gone' }], ['drop_table', {}], ['suspend_user', null]]) {
    assert.equal(checkAction(...bad), null, JSON.stringify(bad));
  }
});

test('a confirmed action never reaches above the manager who confirmed it', () => {
  const [owner, admin, other, user] = [['1', 'owner'], ['2', 'admin'], ['3', 'admin'], ['4', 'user']].map(([id, admin_role]) => ({ id, admin_role }));
  assert.ok(canManage(owner, admin) && !canManage(admin, other) && !canManage(admin, owner) && !canManage(owner, owner));
  assert.equal(profileChange('set_role', { role: 'admin' }, admin, user), null);
  assert.equal(profileChange('suspend_user', {}, admin, owner), null);
  assert.equal(profileChange('suspend_user', {}, { ...admin, suspended: true }, user), null);
  assert.deepEqual(profileChange('set_role', { role: 'moderator' }, admin, user), { admin_role: 'moderator', role: 'user' });
  assert.equal(profileChange('review_request', { approve: true }, admin, user, { requested_role: 'owner' }), null);
  assert.equal(profileChange('review_request', { approve: true }, owner, user, { requested_permission: 'system.settings' }), null);
  assert.deepEqual(profileChange('review_request', { approve: true }, admin, user, { requested_permission: 'audit.view' }), { permissions: ['audit.view'], admin_role: 'moderator', role: 'user' });
  assert.equal(maskEmail('someone@example.com'), 'so***@example.com');
});

test('skills are chosen from the words of the request, in both languages', () => {
  const skills = [{ name: 'design-ui', triggers: ['لون', 'بطاقة', 'button'] }, { name: 'performance', triggers: ['بطيء', 'سرعة', 'slow'] }, { name: 'new-page', triggers: ['صفحة جديدة'] }];
  const names = (t, o) => pickSkills(t, skills, o).map((s) => s.name);
  assert.deepEqual(names('غيّر لون البطاقة في الرئيسية'), ['design-ui']);
  assert.deepEqual(names('الموقع بطئ والسرعة ضعيفة'), ['performance']);
  assert.deepEqual(names('أضف صفحة جديدة للأخبار'), ['new-page']);
  assert.deepEqual(names('make this button faster, it is slow'), ['design-ui', 'performance']);
  assert.deepEqual(names('hello'), []);
  assert.deepEqual(names('hello', { wanted: ['performance', 'nothing'] }), ['performance']);
});

test('each team works with its own skills without being told, and can open the rest', () => {
  const skills = [
    { name: 'player-rules', agents: ['media-agent'], triggers: ['مشغل'] }, { name: 'subtitles', agents: [], triggers: ['subtitle'] },
    { name: 'plan-work', agents: ['lead'], triggers: [] }, { name: 'announcements', agents: ['lead'], triggers: ['اعلان'] },
  ];
  const run = (...a) => { const r = teamSkills(...a); return [r.used.map((s) => s.name), r.library.map((s) => s.name)]; };
  assert.deepEqual(run('media-agent', 'hello', skills), [['player-rules'], ['subtitles']]);
  assert.deepEqual(run('media-agent', 'the subtitle is late', skills), [['player-rules', 'subtitles'], []]);
  assert.deepEqual(run('data-agent', '', skills, { wanted: ['subtitles', 'plan-work'] }), [['subtitles'], ['player-rules']]);
  assert.deepEqual(run('lead', 'اكتب إعلان', skills), [['plan-work', 'announcements'], []]);
  assert.deepEqual(run('lead', 'hello', skills), [['plan-work'], ['announcements']]);
  assert.deepEqual(addSkills(['a'], ['subtitles', 'made-up', 'a'], skills), ['a', 'subtitles']);
  const opened = new Set();
  const open = skillOpener([1, 2, 3, 4, 5].map((n) => ({ name: `s${n}`, content: 'c' })), opened);
  for (const n of [1, 2, 3, 4, 4]) assert.equal(open({ name: `s${n}` }).content, 'c');
  assert.throws(() => open({ name: 's5' }));
  assert.throws(() => open({ name: 'none' }));
  assert.equal(opened.size, 4);
});

test('a skill file is read, and a broken one is refused', () => {
  const s = parseSkill('---\nname: Frontend Design\ndescription: >\n  Guidance for visual\n  interfaces\n---\n# Title\nDo this and then that, always.');
  assert.equal(s.name, 'frontend-design');
  assert.equal(s.description, 'Guidance for visual interfaces');
  assert.ok(s.triggers.includes('interfaces'));
  assert.equal(parseSkill('no front matter'), null);
  assert.equal(checkSkill({ name: 'x', title: 'x', description: 'x', content: 'short' }), null);
});

test('skills come from public GitHub only', () => {
  assert.equal(skillSource('https://github.com/a/b/blob/main/skills/x/SKILL.md').file, 'https://raw.githubusercontent.com/a/b/main/skills/x/SKILL.md');
  assert.deepEqual(skillSource('https://github.com/a/b'), { owner: 'a', repo: 'b', ref: 'HEAD', folder: '' });
  for (const u of ['http://github.com/a/b', 'https://evil.example/a/b/blob/main/SKILL.md', 'https://github.com/a', 'https://github.com/a/b/issues/1', 'x']) assert.equal(skillSource(u), null, u);
});

test('connectors reach public addresses only and look things up by default', () => {
  assert.ok(connectorUrl('https://mcp.example.com/mcp'));
  for (const u of ['http://mcp.example.com', 'https://127.0.0.1/x', 'https://localhost', 'https://[::1]/', 'https://a.internal', 'https://x.supabase.co/rest', 'https://mcp.example.com:8443/', 'https://u:p@mcp.example.com', 'https://2130706433/', 'https://10.0.0.1.nip.io/']) assert.equal(connectorUrl(u), null, u);
  const c = { enabled: true, read_only: true, tools: [{ name: 'search', read: true }, { name: 'delete' }] };
  assert.ok(connectorToolAllowed(c, 'search'));
  assert.ok(!connectorToolAllowed(c, 'delete'));
  assert.ok(connectorToolAllowed({ ...c, read_only: false }, 'delete'));
  assert.ok(!connectorToolAllowed({ ...c, read_only: false }, 'missing'));
});

test('an admin can attach only files from their own folder', () => {
  const me = '00000000-0000-4000-8000-000000000001';
  const ok = { path: `${me}/aaaaaaaa-1111.png`, name: 'a.png', type: 'image/png' };
  assert.equal(checkAttachments([ok, { ...ok, path: 'other/aaaaaaaa.png' }, { ...ok, path: `${me}/../x/aaaaaaaa.png` }, { ...ok, type: 'text/html' }, null], me).length, 1);
});

test('inspection reports are reduced to what is known, and the same fault keeps its mark', () => {
  const [r, ...rest] = checkResults([{ section: 'manga-agent', pages: 2, findings: [{ kind: 'crash', page: '/manga', view: 'phone', detail: 'x' }, { kind: 'other' }] }, { section: 'nobody' }, { section: 'manga-agent' }]);
  assert.equal(rest.length, 0);
  assert.equal(r.findings.length, 1);
  assert.equal(findingMark('a', r.findings[0]), findingMark('a', { ...r.findings[0] }));
  assert.match(findingMark('a', r.findings[0]), /^[A-Za-z0-9_-]{1,64}$/);
});

test('an interrupted job keeps its work, and a reviewed change is only moved', () => {
  const job = { attempts: 1, created_at: new Date().toISOString(), title: 't', patch: 'p' };
  const q = finishPatch(job, { outcome: 'quota', progress: 'read a', patch: 'half' }).row;
  assert.deepEqual([q.status, q.progress, q.patch, q.attempts], ['queued', 'read a', 'half', 0]);
  assert.ok(!('patch' in finishPatch(job, { outcome: 'quota' }).row));
  assert.equal(finishPatch(job, { outcome: 'stale' }).row.rebase, true);
  assert.equal(finishPatch({ ...job, approved_by: 'x' }, { outcome: 'stale' }).row.rebase, false);
  assert.equal(finishPatch(job, { outcome: 'answered', summary: 's' }).row.rebase, false);
});

test('the map puts the fitting file first', () => {
  const f = (path, text) => ({ path, text, symbols: outline(text), lines: text.split('\n').length });
  const files = [f('src/pages/News.jsx', 'export default function News() {}'), f('src/components/ReaderToolbar.jsx', 'export function ReaderToolbar() {}\nconst zoomLevel = 1;'), f('src/lib/a.js', 'const x1y = 2;')];
  assert.equal(rank('make the reader toolbar zoom buttons larger', files)[0].path, 'src/components/ReaderToolbar.jsx');
  assert.deepEqual(outline('export const abc = 1;\n  const inner = 2;\nasync function run() {}'), ['abc:1', 'run:3']);
});

test('old readings are dropped, the request and the last turns stay', () => {
  const reading = (n) => ({ role: 'user', parts: [{ functionResponse: { name: 'read_file', response: { text: `${n}`.repeat(8000) } } }] });
  const contents = [{ role: 'user', parts: [{ text: 'request' }] }];
  for (let i = 1; i <= 6; i += 1) contents.push({ role: 'model', parts: [{ functionCall: { name: 'read_file' } }] }, reading(i));
  const small = compact(contents, 5000);
  assert.equal(small[0], contents[0]);
  assert.equal(small.at(-1), contents.at(-1));
  assert.match(small[2].parts[0].functionResponse.response.note, /Dropped/);
  assert.equal(compact(contents, 1e6), contents);
});

test('teams working together start on different models', () => {
  const list = ['a', 'b', 'c', 'last'];
  assert.deepEqual([1, 2, 3].map((n) => order(list, n)[0]), ['a', 'b', 'c']);
  assert.deepEqual(order(list, 3), ['c', 'a', 'b', 'last']);
  assert.deepEqual(order(list, undefined), list);
});
