import test from 'node:test';
import assert from 'node:assert/strict';
import { isNotStarted, getDisplayStatus, planStatusFor, nextAutoLibraryStatus, UPCOMING_LABEL } from './smartStatus.js';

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

test('stores an unstarted plan entry as coming soon immediately', () => {
  assert.equal(nextAutoLibraryStatus({ status: 'مشاهدة لاحقاً', airingStatus: 'NOT_YET_RELEASED', type: 'TV' }), UPCOMING_LABEL);
  assert.equal(nextAutoLibraryStatus({ status: 'قراءة لاحقاً', airingStatus: 'NOT_YET_RELEASED', type: 'Manga' }), UPCOMING_LABEL);
  assert.equal(nextAutoLibraryStatus({ status: 'قريباً', airingStatus: 'Not yet aired' }), null);
});

test('only a started work returns from coming soon to watch/read later', () => {
  assert.equal(nextAutoLibraryStatus({ status: UPCOMING_LABEL, airingStatus: 'Currently Airing', type: 'TV' }), 'مشاهدة لاحقاً');
  assert.equal(nextAutoLibraryStatus({ status: UPCOMING_LABEL, airingStatus: 'RELEASING', type: 'Manga' }), 'قراءة لاحقاً');
});

test('never rewrites completed, dropped or watching entries', () => {
  assert.equal(nextAutoLibraryStatus({ status: 'مكتمل', airingStatus: 'Finished Airing', type: 'TV' }), null);
  assert.equal(nextAutoLibraryStatus({ status: 'متروك', airingStatus: 'NOT_YET_RELEASED', type: 'TV' }), null);
  assert.equal(nextAutoLibraryStatus({ status: 'يشاهد حالياً', airingStatus: 'NOT_YET_RELEASED', type: 'TV' }), null);
});
