import test from 'node:test';
import assert from 'node:assert/strict';
import { cardFacts, genreNames } from './cardFacts.js';

const soon = { episode: 8, airingAt: Date.now() / 1000 + 3 * 86400 };

test('an airing work says when the next episode comes', () => {
  assert.deepEqual(cardFacts({ nextAiringEpisode: soon }, 'airing', 'ar'), { main: 'بعد 3 ي', meta: 'الحلقة 8', status: false });
  assert.equal(cardFacts({ nextAiringEpisode: soon }, 'airing', 'en').main, 'in 3d');
});

test('an upcoming work shows its start and never an invented day', () => {
  assert.match(cardFacts({ aired: { from: '2027-04-09' } }, 'upcoming', 'en').main, /April 9|9 April/);
  assert.equal(cardFacts({ aired: { from: '2027-04-01' } }, 'upcoming', 'en').main, 'April');
  assert.equal(cardFacts({ year: 2027 }, 'upcoming', 'en').main, '2027');
});

test('season cards name the studio, browsing names the genre', () => {
  const item = { year: 2026, studios: [{ name: 'MAPPA' }], genres: [{ name: 'Action' }] };
  assert.equal(cardFacts(item, 'season', 'ar').meta, 'MAPPA');
  assert.equal(cardFacts(item, 'browse', 'ar').meta, '2026، أكشن');
  assert.deepEqual(genreNames({ genres: ['Unknown Thing'] }, 'ar'), ['Unknown Thing']);
});
