import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesFilter, ratingBucket, seasonOf, statusBucket, typeKey } from './filterMatch.js';

const yes = (item, filter) => assert.equal(matchesFilter(item, filter), true, JSON.stringify([item, filter]));
const no = (item, filter) => assert.equal(matchesFilter(item, filter), false, JSON.stringify([item, filter]));

test('kinds match in every spelling a catalogue or a saved row uses', () => {
  yes({ type: 'One-shot' }, { types: ['oneshot'] });
  yes({ type: 'one_shot' }, { types: ['one-shot'] });
  yes({ type: 'TV Short' }, { types: ['tv'] });
  yes({ type: 'TV Special' }, { types: ['special'] });
  yes({ type: 'تلفاز' }, { types: ['tv'] });
  yes({ type: 'Manhwa' }, { types: ['manga', 'manhwa'] });
  no({ type: 'Manhua' }, { types: ['manga'] });
  no({}, { types: ['tv'] });
  assert.equal(typeKey('فيلم'), 'movie');
});

test('an ongoing manga passes the ongoing filter, under its old name too', () => {
  yes({ status: 'Publishing' }, { status: 'airing' });
  yes({ status: 'Publishing' }, { status: 'publishing' });
  yes({ status: 'Currently Airing' }, { status: 'airing' });
});

test('a cancelled work is not a finished one', () => {
  no({ status: 'Discontinued' }, { status: 'complete' });
  yes({ status: 'Discontinued' }, { status: 'cancelled' });
  no({ status: 'Not yet aired' }, { status: 'airing' });
  assert.equal(statusBucket('Finished Airing'), 'complete');
  assert.equal(statusBucket('On Hiatus'), 'hiatus');
  assert.equal(statusBucket('مكتمل'), '', 'the reader\'s own shelf is not the work\'s state');
});

test('every MyAnimeList age rating lands in its own bucket', () => {
  assert.equal(ratingBucket('G - All Ages'), 'g');
  assert.equal(ratingBucket('PG - Children'), 'pg');
  assert.equal(ratingBucket('PG-13 - Teens 13 or older'), 'pg13');
  assert.equal(ratingBucket('R - 17+ (violence & profanity)'), 'r17');
  assert.equal(ratingBucket('R+ - Mild Nudity'), '');
  assert.equal(ratingBucket('safe'), 'g');
  assert.equal(ratingBucket(''), '');
  no({}, { rating: 'g' });
});

test('years: one year, a range, and an unknown year', () => {
  yes({ aired: { from: '2014-10-01' } }, { year: '2014' });
  no({ aired: { from: '2015-01-01' } }, { year: '2014' });
  yes({ year: 2016 }, { year: '2014', yearTo: '2018' });
  no({ year: 2019 }, { year: '2014', yearTo: '2018' });
  no({}, { year: '2014' });
});

test('seasons', () => {
  yes({ season: 'WINTER', year: 2024 }, { season: 'winter' });
  // Started in December, belongs to the next year's winter.
  yes({ season: 'winter', year: 2024, aired: { from: '2023-12-28' } }, { season: 'winter', year: '2024' });
  yes({ aired: { from: '2024-07-01T00:00:00Z' } }, { season: 'summer' });
  no({ releaseDate: '2014' }, { season: 'winter' });
  assert.equal(seasonOf('2014'), '');
});

test('length and score need a known number', () => {
  yes({ type: 'TV', episodes: 12 }, { length: 'short' });
  no({ type: 'TV', episodes: 12 }, { length: 'medium' });
  yes({ type: 'Manga', chapters: 700 }, { length: 'epic' });
  no({ type: 'TV' }, { length: 'short' });
  yes({ score: 8 }, { minScore: '8' });
  no({ score: 7.99 }, { minScore: '8' });
  no({}, { minScore: '5' });
});

test('genres: all required, none excluded, whole names only', () => {
  const work = { genres: [{ mal_id: 1, name: 'Action' }], themes: [{ mal_id: 62, name: 'Isekai' }], filterIds: [1001] };
  yes(work, { genres: [1, 62, 1001] });
  no(work, { genres: [1, 4] });
  no(work, { exclude: [62] });
  no({ genre: 'Action, Team Sports' }, { genres: [30] });
  yes({ genre: 'أكشن, رياضي' }, { genres: [1, 30] });
});
