import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyError, triageError, buildDiagnosticText } from './errorMonitor.js';

test('offline and fetch failures are not uploaded as app bugs', () => {
  const offline = classifyError(new TypeError('Failed to fetch'));
  assert.equal(offline.category, 'network');
  assert.equal(offline.reportable, false);

  const aborted = classifyError(new DOMException('The operation was aborted', 'AbortError'));
  assert.equal(aborted.category, 'network');
  assert.equal(aborted.reportable, false);
});

test('stale chunks are a fatal release incident', () => {
  const incident = classifyError(new Error('Failed to fetch dynamically imported module: /assets/Home.js'));
  assert.equal(incident.category, 'build');
  assert.equal(incident.reportable, true);
  assert.equal(incident.severity, 'fatal');
});

test('server and player failures are reportable', () => {
  const server = classifyError(new Error('Bad Gateway'), { status: 502 });
  assert.equal(server.category, 'server');
  assert.equal(server.reportable, true);

  const media = classifyError(new Error('HLS manifestLoadError'), { kind: 'media' });
  assert.equal(media.category, 'media');
  assert.equal(media.reportable, true);
});

test('triage routes each category to the right agent', () => {
  const player = triageError(classifyError(new Error('HLS fatal error')), new Error('HLS fatal error'));
  assert.equal(player.agent, 'media-agent');

  const reader = triageError(classifyError(new Error('chapter pages failed')), new Error('chapter pages failed'));
  assert.equal(reader.agent, 'manga-agent');

  const build = triageError(classifyError(new Error('Loading chunk 42 failed')), new Error('Loading chunk 42 failed'));
  assert.equal(build.agent, 'release-agent');
});

test('diagnostic text contains route, version and the actual message', () => {
  const text = buildDiagnosticText({ details: 'boom', context: { source: 'test' }, triage: { agent: 'frontend-agent' } });
  assert.match(text, /My Zord diagnostic report/);
  assert.match(text, /boom/);
  assert.match(text, /frontend-agent/);
  assert.match(text, /Context:/);
});

test('a request cancelled by leaving the page is not an app error', () => {
  for (const text of ['Fetch is aborted', 'AbortError: The operation was aborted.']) {
    assert.equal(classifyError(new Error(text)).ignored, true);
  }
});
