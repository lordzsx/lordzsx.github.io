import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPremiered, premieredStatus, refreshOrder, savedStatusFor } from './premiere.js';
import { nextAutoLibraryStatus, UPCOMING_LABEL } from './smartStatus.js';

const NOW = new Date(2027, 0, 5, 12).getTime();
const HOUR = 3600;
const soon = (extra) => ({ status: 'NOT_YET_RELEASED', ...extra });
const ep = (episode, inSeconds) => ({ nextAiringEpisode: { episode, airingAt: NOW / 1000 + inSeconds } });

test('a work is out from its first episode, release day or first chapter', () => {
  assert.equal(hasPremiered(soon(ep(1, HOUR)), NOW), false);
  assert.equal(hasPremiered(soon(ep(1, -1)), NOW), true);
  assert.equal(hasPremiered(soon(ep(2, 6 * 24 * HOUR)), NOW), true);
  assert.equal(hasPremiered(soon({ startDate: { year: 2027, month: 1, day: 5 } }), NOW), true);
  assert.equal(hasPremiered(soon({ startDate: { year: 2027, month: 1, day: 6 } }), NOW), false);
  assert.equal(hasPremiered(soon(), NOW, 1), true);
  assert.equal(hasPremiered({ status: 'RELEASING' }, NOW), true);
});

test('a vague date, a cancelled work or no answer never counts as out', () => {
  assert.equal(hasPremiered(soon({ startDate: { year: 2027, month: 1, day: null } }), NOW), false);
  assert.equal(hasPremiered(soon({ startDate: { year: 2026, month: null, day: null } }), NOW), false);
  assert.equal(hasPremiered({ status: 'CANCELLED' }, NOW), false);
  assert.equal(hasPremiered(undefined, NOW), false);
});

test('the hour of the first episode wins over the day', () => {
  assert.equal(hasPremiered(soon({ startDate: { year: 2027, month: 1, day: 5 }, ...ep(1, HOUR) }), NOW), false);
});

test('a work that came out goes to watch or read later, films too', () => {
  const status = (type) => nextAutoLibraryStatus({ type, status: UPCOMING_LABEL, airingStatus: premieredStatus({ type }) });
  assert.equal(status('TV'), 'مشاهدة لاحقاً');
  assert.equal(status('Movie'), 'مشاهدة لاحقاً');
  assert.equal(status('Manga'), 'قراءة لاحقاً');
  assert.equal(premieredStatus({ type: 'فيلم' }), 'Finished Airing');
});

test('a refresh does not send a started work back while the source is late', () => {
  const item = { type: 'TV', status: 'مشاهدة لاحقاً', airingStatus: 'Currently Airing' };
  assert.equal(savedStatusFor(item, soon(ep(1, -60)), NOW), 'Currently Airing');
  assert.equal(savedStatusFor(item, soon(ep(1, HOUR)), NOW), 'Not yet aired');
  assert.equal(savedStatusFor(item, { chapters: 5 }, NOW), 'Currently Airing');
});

test('waiting works are always refreshed, the rest longest-waiting first', () => {
  const at = (h) => new Date(NOW - h * 3600000).toISOString();
  const row = (id, h, airingStatus = 'Finished Airing') => ({ item: { id, airingStatus, lastUpdated: h === null ? null : at(h) } });
  const rows = [row('a', 2), row('b', 9), row('fresh', 0.1), row('never', null), row('soon', 0.1, 'Not yet aired')];
  assert.deepEqual(refreshOrder(rows, NOW, 3600000, 2).map((r) => r.item.id), ['soon', 'never', 'b']);
});
