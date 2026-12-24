import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
let online = true;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get onLine() { return online; }, userAgent: 'test' } });

const { buildReport, reportMark, sendWorkReport, flushWorkReports } = await import('./workReports.js');
const base = { type: 'manga', id: '13', title: 'One Piece', kind: 'translation', number: '1100', note: 'صفحات بالإنجليزية', path: '/discover/manga/13' };

test('a report never looks like an error the agents would pick up', () => {
  const r = buildReport(base);
  assert.equal(r.severity, 'info');
  assert.equal(r.category, 'report');
  assert.equal(r.message, 'One Piece · ترجمة ناقصة أو خاطئة · الفصل 1100');
  assert.equal(r.context.note, 'صفحات بالإنجليزية');
});

test('the number is dropped where it means nothing', () => {
  assert.equal(buildReport({ ...base, kind: 'cover' }).context.number, '');
});

test('marks fit the incident inbox, even for the longest ids', () => {
  const mark = reportMark({ type: 'manga', source: 'md', id: '01234567-89ab-cdef-0123-456789abcdef', kind: 'translation', number: '10.5' });
  assert.match(mark, /^[A-Za-z0-9_-]{1,64}$/);
  assert.match(mark, /10-5$/);
});

test('sends once a day for the same problem', async () => {
  store.clear();
  const out = [];
  const send = async (r) => { out.push(r); };
  assert.equal(await sendWorkReport(base, send), 'sent');
  assert.equal(await sendWorkReport(base, send), 'again');
  assert.equal(await sendWorkReport({ ...base, number: '1101' }, send), 'sent');
  assert.equal(out.length, 2);
});

test('a refused report can be sent again', async () => {
  store.clear();
  await assert.rejects(sendWorkReport(base, async () => { throw new Error('no'); }));
  assert.equal(await sendWorkReport(base, async () => {}), 'sent');
});

test('without a connection it is kept, then sent once', async () => {
  store.clear();
  online = false;
  const out = [];
  const send = async (r) => { out.push(r); };
  assert.equal(await sendWorkReport(base, send), 'saved');
  assert.equal(await flushWorkReports(send), 0);
  online = true;
  assert.equal(await flushWorkReports(async () => { throw new Error('down'); }), 0);
  assert.equal(await flushWorkReports(send), 1);
  assert.equal(await flushWorkReports(send), 0);
  assert.equal(out.length, 1);
});
