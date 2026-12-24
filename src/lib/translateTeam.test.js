import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeGlossary, parseLines, parseSubtitles, runTeam, summary, toBatches, toSrt } from './translateTeam.js';
import { readAnswer, readRequest, reviewPrompt, schemaFor, translatePrompt } from '../../supabase/functions/translate-team/team.js';

const mark = (id, score, rewrite = '') => ({ id, accuracy: 30, voice: score - 70, consistency: 20, fit: 20, score, issue: rewrite ? 'stiff' : '', rewrite });
const job = (n = 2) => ({ lang: 'ar', kind: 'manga', work: 'W', brief: '', glossary: [], lines: parseLines(Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n')) });

function fakeTeam({ reviews, fail = {} }) {
  const calls = [];
  const call = async (body) => {
    calls.push(body);
    if (fail[calls.length]) throw Object.assign(new Error('x'), { code: fail[calls.length] });
    if (body.step === 'translate') return { glossary: [{ term: 'Rin', translation: 'رين' }], lines: body.lines.map((l) => ({ id: l.id, original: l.original, text: `t${l.id}`, tag: 'DIALOGUE' })) };
    return { lines: reviews.shift()(body.lines) };
  };
  return { call, calls };
}

test('all lines at 90 or more cost two requests', async () => {
  const { call, calls } = fakeTeam({ reviews: [(l) => l.map((x) => mark(x.id, 95))] });
  const out = await runTeam(call, job());
  assert.equal(calls.length, 2);
  assert.equal(out.error, undefined);
  assert.deepEqual(summary(out.lines), { score: 95, approved: 2, weak: 0, unscored: 0, rewritten: 0 });
  assert.equal(calls[1].glossary[0].term, 'Rin');
});

test('only weak lines are rewritten and reviewed again', async () => {
  const { call, calls } = fakeTeam({ reviews: [(l) => l.map((x) => (x.id === 2 ? mark(2, 80, 'better') : mark(x.id, 96))), (l) => l.map((x) => mark(x.id, 93))] });
  const out = await runTeam(call, job(3));
  assert.deepEqual(calls[2].lines.map((l) => [l.id, l.text]), [[2, 'better']]);
  assert.deepEqual([out.lines[1].text, out.lines[1].score, out.lines[1].before], ['better', 93, 't2']);
});

test('a worse rewrite is dropped and the line stays marked weak', async () => {
  const { call } = fakeTeam({ reviews: [(l) => l.map((x) => mark(x.id, 85, 'worse')), (l) => l.map((x) => mark(x.id, 75))] });
  const out = await runTeam(call, job(1));
  assert.deepEqual([out.lines[0].text, out.lines[0].score], ['t1', 85]);
  assert.equal(summary(out.lines).weak, 1);
});

test('a failed review keeps the translation, unscored', async () => {
  const { call } = fakeTeam({ reviews: [], fail: { 2: 'quota' } });
  const out = await runTeam(call, job());
  assert.equal(out.error.code, 'quota');
  assert.equal(summary(out.lines).unscored, 2);
});

test('a later batch failing keeps the finished ones', async () => {
  const { call } = fakeTeam({ reviews: [(l) => l.map((x) => mark(x.id, 95))], fail: { 3: 'quota' } });
  const out = await runTeam(call, job(50));
  assert.equal(out.lines.length, 40);
  assert.equal(out.error.code, 'quota');
});

test('subtitles keep their timing through a round trip', () => {
  const lines = parseSubtitles('WEBVTT\n\n00:01.500 --> 00:03.000 align:start\n<i>Hi</i>\nyou\n\n2\n01:00:04,000 --> 01:00:05,250\nBye');
  assert.deepEqual(lines.map((l) => [l.original, l.seconds]), [['Hi\nyou', 1.5], ['Bye', 1.25]]);
  assert.equal(toSrt(lines.map((l) => ({ ...l, text: 'x' }))), '1\n00:00:01,500 --> 00:00:03,000\nx\n\n2\n01:00:04,000 --> 01:00:05,250\nx\n');
  assert.equal(toBatches(Array.from({ length: 81 }, (_, id) => ({ id, original: 'a' }))).length, 3);
});

test('a separator line holding spaces still splits cues', () => {
  const lines = parseSubtitles('1\n00:00:01,000 --> 00:00:02,000\nA\n  \n2\n00:00:03,000 --> 00:00:04,000\nB');
  assert.deepEqual(lines.map((l) => l.original), ['A', 'B']);
});

test('a line over the limit is refused, not cut', () => {
  assert.equal(readRequest({ step: 'translate', lines: [{ id: 1, original: 'x'.repeat(601) }] }).error, 'too_long');
  assert.equal(readRequest({ step: 'translate', lines: [{ id: 1, original: 'x'.repeat(600) }] }).error, undefined);
});

test('a passing line carries no complaint', () => {
  const r = readRequest({ step: 'review', lines: [{ id: 1, original: 'a', text: 'b' }] });
  const [line] = readAnswer(r, JSON.stringify({ lines: [{ id: 1, accuracy: 30, voice: 28, consistency: 20, fit: 20, issue: 'i', rewrite: 'c' }] })).lines;
  assert.deepEqual([line.issue, line.rewrite], ['', '']);
});

test('the saved glossary wins over new guesses', () => {
  const out = mergeGlossary([{ term: 'Rin', translation: 'رِن' }], [{ term: 'rin ', translation: 'رين' }, { term: 'Ki', translation: 'كي' }]);
  assert.deepEqual(out.map((g) => g.translation), ['رِن', 'كي']);
});

test('the server checks requests', () => {
  assert.equal(readRequest(null).error, 'bad_step');
  assert.equal(readRequest({ step: 'translate' }).error, 'empty');
  assert.equal(readRequest({ step: 'translate', image: { mime: 'image/svg+xml', data: 'AA' } }).error, 'bad_image');
  assert.equal(readRequest({ step: 'translate', lines: job(61).lines }).error, 'too_long');
  assert.equal(readRequest({ step: 'review', lines: job(1).lines }).error, 'empty');
  assert.equal(readRequest({ step: 'translate', lines: [{ id: 1, original: 'a' }, { id: 1, original: 'b' }] }).error, 'bad_lines');
  const r = readRequest({ step: 'translate', ...job(1) });
  assert.match(translatePrompt(r), /line 1/);
  assert.match(reviewPrompt(r), /strict quality reviewer/);
});

test('the server adds up the score itself and refuses missing lines', () => {
  const r = readRequest({ step: 'review', lines: [{ id: 1, original: 'a', text: 'b' }] });
  const [line] = readAnswer(r, JSON.stringify({ lines: [{ id: 1, accuracy: 99, voice: 20, consistency: 20, fit: 15, issue: 'i', rewrite: 'c' }] })).lines;
  assert.deepEqual([line.accuracy, line.score, line.rewrite], [30, 85, 'c']);
  assert.equal(readAnswer(r, '{"lines":[]}'), null);
  assert.equal(readAnswer(r, 'oops'), null);
});

test('page images give lines with valid boxes only', () => {
  const r = readRequest({ step: 'translate', image: { mime: 'image/jpeg', data: 'AAAA' } });
  assert.ok(schemaFor(r).properties.lines.items.properties.box);
  const out = readAnswer(r, JSON.stringify({ glossary: [], lines: [{ id: 1, original: 'あ', text: 'a', tag: 'X', box: [0, 0, 100, 100] }, { id: 2, original: 'い', text: 'b', box: [9, 9, 1, 1] }] }));
  assert.deepEqual(out.lines.map((l) => [l.tag, l.box]), [['DIALOGUE', [0, 0, 100, 100]], ['DIALOGUE', null]]);
});
