import test from 'node:test';
import assert from 'node:assert/strict';
import { isNotStarted, getDisplayStatus, planStatusFor, UPCOMING_LABEL } from './smartStatus.js';

test('detects upcoming works from Jikan and AniList status keys', () => {
  assert.equal(isNotStarted({ status: 'Not yet aired' }), true);
  assert.equal(isNotStarted({ airingStatus: 'NOT_YET_RELEASED' }), true);
  assert.equal(isNotStarted({ status: 'On Hiatus' }), false);
  assert.equal(isNotStarted({ status: 'Currently Airing' }), false);
});

test('uses the plan status for an unstarted anime or manga', () => {
  assert.equal(planStatusFor({ type: 'TV' }), 'مشاهدة لاحقاً');
  assert.equal(planStatusFor({ type: 'Manga' }), 'قراءة لاحقاً');
  assert.equal(planStatusFor({ section: 'manga', type: 'TV' }), 'قراءة لاحقاً');
});

test('keeps upcoming automatic and restores legacy upcoming rows after release', () => {
  assert.equal(getDisplayStatus({ status: 'مشاهدة لاحقاً', airingStatus: 'NOT_YET_RELEASED' }).label, UPCOMING_LABEL);
  assert.equal(getDisplayStatus({ status: UPCOMING_LABEL, type: 'TV' }).label, 'مشاهدة لاحقاً');
  assert.equal(getDisplayStatus({ status: UPCOMING_LABEL, type: 'Manga' }).label, 'قراءة لاحقاً');
});
