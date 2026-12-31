import test from 'node:test';
import assert from 'node:assert/strict';
import { dropRepeats, readAniListEntry, readMalExport, statusWord, summarize, unitsDone } from './listImportCore.js';

const XML = `<?xml version="1.0" encoding="UTF-8" ?><myanimelist>
<myinfo><user_id>1</user_id><user_export_type>1</user_export_type></myinfo>
<anime><series_animedb_id>21</series_animedb_id><series_title><![CDATA[One Piece & <friends>]]></series_title><series_episodes>0</series_episodes>
<my_watched_episodes>1100</my_watched_episodes><my_start_date>2020-01-05</my_start_date><my_finish_date>0000-00-00</my_finish_date><my_status>Watching</my_status></anime>
<anime><series_animedb_id>1</series_animedb_id><series_title>Cowboy &amp; Bebop</series_title><my_watched_episodes>26</my_watched_episodes><my_finish_date>2019-00-00</my_finish_date><my_status>2</my_status></anime>
<anime><series_animedb_id>5</series_animedb_id><series_title><![CDATA[Bad]]></series_title><my_status>???</my_status></anime>
</myanimelist>`;

test('a MyAnimeList export is read, with its dates and titles', () => {
  const [a, b, ...rest] = readMalExport(XML);
  assert.deepEqual(rest, []);
  assert.deepEqual(a, { section: 'anime', malId: '21', alId: '', group: 'current', title: 'One Piece & <friends>', progress: 1100, score: 0, day: '2020-01-05' });
  assert.deepEqual([b.title, b.group, b.day], ['Cowboy & Bebop', 'completed', '2019-01-01']);
});

test('manga exports name their fields differently', () => {
  const [m] = readMalExport('<myanimelist><manga><manga_mangadb_id>13</manga_mangadb_id><manga_title><![CDATA[M]]></manga_title><my_read_chapters>7</my_read_chapters><my_status>Plan to Read</my_status></manga></myanimelist>');
  assert.deepEqual([m.section, m.malId, m.progress, statusWord(m.group, 'manga')], ['manga', '13', 7, 'قراءة لاحقاً']);
});

test('another file is refused', () => {
  assert.equal(readMalExport('<html></html>'), null);
  assert.equal(readMalExport('{"anime":[]}'), null);
});

test('AniList entries keep the finish day, and repeats are dropped', () => {
  const e = readAniListEntry({ status: 'REPEATING', progress: 3, updatedAt: 1767225600, completedAt: { year: 2024, month: 5, day: null }, media: { id: 7, idMal: null, title: { romaji: 'X' } } }, 'anime');
  assert.deepEqual([e.group, e.day, e.malId, e.alId], ['current', '2024-05-01', '', '7']);
  assert.equal(dropRepeats([e, { ...e }]).length, 1);
  assert.equal(readAniListEntry({ status: 'CURRENT', media: null }, 'anime'), null);
});

test('a finished work is ticked in full, any other up to where it stands', () => {
  assert.equal(unitsDone({ progress: 0, group: 'completed' }, 26).length, 26);
  assert.deepEqual(unitsDone({ progress: 2, group: 'dropped' }, 26), ['1', '2']);
});

test('the summary counts lists and what is here already', () => {
  const works = [{ id: '1', entry: { section: 'anime', group: 'completed' } }, { id: '2', entry: { section: 'anime', group: 'planning' } }];
  const s = summarize(works, (_section, id) => id === '1');
  assert.deepEqual([s.anime.total, s.anime.known, s.anime.groups.completed, s.manga.total], [2, 1, 1, 0]);
});

test('a rating travels with its work, and "not rated" stays 0', () => {
  const [m] = readMalExport('<myanimelist><anime><series_animedb_id>1</series_animedb_id><my_score>9</my_score><my_status>Completed</my_status></anime></myanimelist>');
  assert.equal(m.score, 9);
  assert.equal(readAniListEntry({ status: 'COMPLETED', score: 8, media: { id: 7 } }, 'anime').score, 8);
  assert.equal(readAniListEntry({ status: 'COMPLETED', media: { id: 7 } }, 'anime').score, 0);
});
