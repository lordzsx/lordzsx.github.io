import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { editable, inspect } from './guard.mjs';
import { makeTools } from './tools.mjs';
import { canManage, checkAction, clean, finishPatch, maskEmail, profileChange, isAgent, isManager, isSafeRepoPath, runnerClaimsOk } from '../../supabase/functions/site-agents/policy.js';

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
