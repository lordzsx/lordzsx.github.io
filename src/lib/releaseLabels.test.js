import test from 'node:test';
import assert from 'node:assert/strict';
import {
  labelFromTitle, labelForRelease, buildChapterLabels, buildEpisodeLabels, seasonNumberFromTitles,
} from './releaseLabelsCore.js';

test('chapter 0 is the prologue, and a trailer title wins over numbering', () => {
  assert.equal(labelForRelease({ unit: 'chapter', number: 0 }).key, 'prologue');
  assert.equal(labelFromTitle('Official Trailer').key, 'trailer');
  assert.equal(labelForRelease({ unit: 'chapter', number: 5, title: 'Trailer' }).key, 'trailer');
});

test('explicit season finale keeps its season number', () => {
  const label = labelFromTitle('Season 3 finale');
  assert.equal(label.key, 'seasonFinale');
  assert.equal(label.ar, 'نهاية الموسم 3');
  assert.equal(label.en, 'Season 3 finale');
});

test('episode finale: sequel means season finale, finished means series finale', () => {
  assert.equal(labelForRelease({
    unit: 'episode', number: 12, total: 12, status: 'FINISHED', hasSequel: true, seasonNumber: 3,
  }).ar, 'نهاية الموسم 3');
  assert.equal(labelForRelease({
    unit: 'episode', number: 12, total: 12, status: 'FINISHED',
  }).key, 'seriesFinale');
  assert.equal(labelForRelease({
    unit: 'episode', number: 11, total: 12, status: 'FINISHED',
  }), null);
});

test('a confirmed next episode prevents a false finale label', () => {
  assert.equal(labelForRelease({
    unit: 'episode', number: 1180, total: 1180, status: 'RELEASING', stillAiring: true,
  }), null);
  const labels = buildEpisodeLabels({
    total: 1180, status: 'RELEASING', seasonNumber: 3, hasSequel: true, stillAiring: true,
  });
  assert.equal(labels[1180], undefined);
});

test('an announced last episode still gets a finale label when the show has ended', () => {
  const labels = buildEpisodeLabels({ total: 12, status: 'FINISHED' });
  assert.equal(labels[12].key, 'seriesFinale');
  assert.equal(labels[11], undefined);
});

test('manga finale is only emitted for the last known chapter', () => {
  const labels = buildChapterLabels({
    chapters: [{ chapter: '1' }, { chapter: '2' }, { chapter: '3' }],
    total: 3,
    status: 'completed',
  });
  assert.equal(labels.get('3').key, 'seriesFinale');
  assert.equal(labels.has('2'), false);
});

test('season number can come from a work title', () => {
  assert.equal(seasonNumberFromTitles(['Some Anime Season 4']), 4);
  assert.equal(seasonNumberFromTitles(['الموسم 2']), 2);
  assert.equal(seasonNumberFromTitles(['Some Anime']), null);
});
