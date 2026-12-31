import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, countVotes, genreTaste, likingOf, pickSeeds, reasonOf, SEEDS } from './tasteCore.js';

const work = (key, extra = {}) => ({ key, title: key, genres: '', at: 0, ...extra });

test("the reader's own rating outranks the list a work sits in", () => {
  assert.ok(likingOf({ rating: 10, status: 'متروك' }) > likingOf({ status: 'مكتمل', favorite: true }));
  assert.ok(likingOf({ rating: 3, status: 'مكتمل', favorite: true }) < 0);
  assert.ok(likingOf({ status: 'متروك' }) < 0);
});

test('planned and disliked works never start a suggestion', () => {
  const seeds = pickSeeds([work('a', { rating: 9 }), work('b', { status: 'مشاهدة لاحقاً' }), work('c', { rating: 4 }), work('d', { status: 'مكتمل' })]);
  assert.deepEqual(seeds.map((s) => s.key), ['a', 'd']);
  assert.deepEqual(pickSeeds([]), []);
});

test('the best works stay every day, the others take turns and never repeat', () => {
  const works = Array.from({ length: 30 }, (_, i) => work(`w${i}`, { status: 'مكتمل', at: -i }));
  const [one, two] = [pickSeeds(works, 1), pickSeeds(works, 2)].map((l) => l.map((s) => s.key));
  assert.deepEqual(one.slice(0, 6), two.slice(0, 6));
  assert.notDeepEqual(one, two);
  assert.equal(new Set(one).size, SEEDS);
  assert.equal(pickSeeds(works.slice(0, 7), 5).length, 7);
});

test('a work that several liked works lead to comes first, with its strongest reason', () => {
  const a = { ...work('a', { rating: 10 }), liking: 5 };
  const b = { ...work('b'), liking: 1 };
  const votes = countVotes([{ seed: b, list: [{ id: 1, votes: 5000 }, { id: 2, votes: 4000 }] }, { seed: a, list: [{ id: 1, votes: 40 }, { id: 3, votes: -2 }] }]);
  assert.ok(votes.get(1).score > votes.get(2).score);
  assert.equal(votes.get(1).seed.key, 'a');
  assert.equal(votes.has(3), false);
});

test('taste moves the order, and one reason does not fill the row', () => {
  const taste = genreTaste([work('x', { rating: 10, genres: 'Mystery, Drama' }), work('y', { rating: 10, genres: 'Mystery' }), work('z', { rating: 1, genres: 'Ecchi' })]);
  assert.ok(taste.get('mystery') > taste.get('drama') && taste.get('ecchi') < 0);
  const s1 = { key: 's1' }; const s2 = { key: 's2' };
  const order = arrange([
    { id: 1, score: 1, genres: 'Ecchi', seed: s1 }, { id: 2, score: 1, genres: 'Mystery', seed: s1 },
    { id: 3, score: 0.95, genres: 'Mystery', seed: s1 }, { id: 4, score: 0.9, genres: 'Mystery', seed: s2 },
  ], taste).map((c) => c.id);
  assert.deepEqual(order, [2, 4, 3, 1]);
});

test('each suggestion says why', () => {
  assert.deepEqual(reasonOf(work('a', { rating: 9, favorite: true })), { kind: 'rated', title: 'a', score: 9 });
  assert.equal(reasonOf(work('a', { favorite: true, status: 'مكتمل' })).kind, 'favorite');
  assert.equal(reasonOf(work('a', { status: 'مكتمل' })).kind, 'finished');
  assert.equal(reasonOf(work('a', { status: 'يقرأ حالياً' })).kind, 'following');
});
