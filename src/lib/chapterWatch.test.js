import test from 'node:test';
import assert from 'node:assert/strict';
import { isRise, newestByWork, pickSeries, pushPayload } from '../../supabase/functions/push-check/chapters.js';

const row = (chapter, id, links) => ({ attributes: { chapter }, relationships: [{ type: 'manga', id, attributes: { links } }] });

test('a feed gives the highest chapter under every key a library may use', () => {
  const found = newestByWork([row('7', 'u1', { mal: '13', al: '9' }), row('8.5', 'u1', { mal: '13', al: '9' }), row(null, 'u2', {}), row('3', 'u3', null)]);
  assert.deepEqual([...found], [['13', 8.5], ['al:9', 8.5], ['md:u1', 8.5], ['md:u3', 3]]);
});

test('only a believable step up is a new chapter', () => {
  assert.equal(isRise(10, 11), true);
  assert.equal(isRise(10, 10), false);
  assert.equal(isRise(10, 1000), false);
  assert.equal(isRise(0, 1202), true);
});

test('a series needs the same title and is never the novel', () => {
  const results = [{ hit_title: 'Legend', record: { series_id: 1, title: 'Legend', type: 'Novel' } }, { hit_title: 'Legend of X', record: { series_id: 2, title: 'Legend of X' } }, { hit_title: 'レジェンド', record: { series_id: 3, title: 'Legend (Manga)' } }];
  assert.equal(pickSeries(results, ['Legend']), null);
  assert.equal(pickSeries(results, ['Legend', 'レジェンド']), 3);
});

test('the push carries the cover and opens the chapter', () => {
  const p = pushPayload({ title: 'One Piece', cover: 'https://x/c.jpg', path: '/discover/manga/13', work_key: '13' }, 1203, 'ar');
  assert.equal(p.image, 'https://x/c.jpg');
  assert.equal(p.data.path, '/discover/manga/13?chapter=1203');
  assert.equal(p.body, 'صدر الفصل 1203');
});
