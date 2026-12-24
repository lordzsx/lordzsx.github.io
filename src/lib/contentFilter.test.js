import test from 'node:test';
import assert from 'node:assert/strict';

const memory = new Map();
globalThis.localStorage = {
  getItem: (k) => (memory.has(k) ? memory.get(k) : null),
  setItem: (k, v) => memory.set(k, String(v)),
  removeItem: (k) => memory.delete(k),
  key: (i) => [...memory.keys()][i] ?? null,
  get length() { return memory.size; },
};
globalThis.sessionStorage = globalThis.localStorage;

const { isBlocked, isBlockedStorageItem, markRestrictedId } = await import('./contentFilter.js');
const { onlyAllowed, onlyAllowedTitles } = await import('./adultCheck.js');

const answer = (data) => { globalThis.fetch = async (_url, init) => ({ ok: true, json: async () => ({ data: data(JSON.parse(init.body)) }) }); };

test('+18 works are banned by flag, rating, genre or title', () => {
  assert.equal(isBlocked({ mal_id: 1, type: 'TV', title: 'A', isAdult: true }), true);
  assert.equal(isBlocked({ mal_id: 2, type: 'OVA', title: 'B', rating: 'Rx - Hentai' }), true);
  assert.equal(isBlocked({ mal_id: 3, type: 'TV', title: 'C', genres: [{ mal_id: 49, name: 'Erotica' }] }), true);
  assert.equal(isBlocked({ id: 'md:x', title: 'D', contentRating: 'erotica' }), true);
  assert.equal(isBlocked({ mal_id: 5, title: 'E XXX', type: 'TV' }), true);
});

test('R+ and ecchi stay visible, by the owner\'s choice', () => {
  assert.equal(isBlocked({ mal_id: 10, type: 'TV', title: 'F', rating: 'R+ - Mild Nudity', genres: [{ mal_id: 9, name: 'Ecchi' }] }), false);
});

test('xxxHOLiC is an ordinary work, even if an older rule remembered it', () => {
  markRestrictedId({ mal_id: 861, type: 'TV', title: 'x' });
  assert.equal(isBlocked({ mal_id: 861, type: 'TV', title: 'xxxHOLiC' }), false);
  assert.equal(isBlocked({ mal_id: 861, type: 'TV' }), false);
});

test('a banned manga id does not hide the anime with the same number', () => {
  markRestrictedId({ malId: '700', section: 'manga', isAdult: true });
  assert.equal(isBlocked({ mal_id: 700, type: 'TV Special', title: 'G' }), false);
  assert.equal(isBlockedStorageItem({ malId: '700', type: 'تلفاز', title: 'G' }), false);
  assert.equal(isBlockedStorageItem({ malId: '700', type: 'مانهوا', title: 'H' }), true);
});

test('names without details are kept only when the lookup vouches for them', async () => {
  answer(() => ({ Page: { media: [
    { idMal: 21, isAdult: false, genres: ['Action'], tags: [{ name: "Boys' Love", rank: 40 }] },
    { idMal: 22, isAdult: true, genres: ['Hentai'], tags: [] },
  ] } }));
  const kept = await onlyAllowed([{ mal_id: 21, title: 'ok' }, { mal_id: 22, title: 'bad' }, { mal_id: 23, title: '?' }], 'anime');
  assert.deepEqual(kept.map((e) => e.mal_id), [21]);
  // The answer reaches every other page through the content filter.
  assert.equal(isBlocked({ mal_id: 22, type: 'TV', title: 'bad' }), true);
});

test('a failed lookup shows nothing unverified, and is asked again', async () => {
  globalThis.fetch = async () => { throw new Error('offline'); };
  assert.deepEqual(await onlyAllowed([{ mal_id: 31, title: 'x' }], 'manga'), []);
  answer(() => ({ Page: { media: [{ idMal: 31, isAdult: false, genres: [], tags: [] }] } }));
  assert.equal((await onlyAllowed([{ mal_id: 31, title: 'x' }], 'manga')).length, 1);
});

test('title-only rows need an exact, clean match', async () => {
  answer(() => ({
    r0: { media: [{ isAdult: false, genres: [], tags: [], title: { romaji: 'Good Work' }, synonyms: [] }] },
    r1: { media: [{ isAdult: true, genres: [], tags: [], title: { english: 'Bad Work' }, synonyms: [] }] },
    r2: { media: [{ isAdult: false, genres: [], tags: [], title: { english: 'Something else' }, synonyms: [] }] },
  }));
  const kept = await onlyAllowedTitles([{ title: 'Good  Work!' }, { title: 'Bad Work' }, { title: 'Nobody knows' }]);
  assert.deepEqual(kept.map((r) => r.title), ['Good  Work!']);
});

test('text books are hidden by their format, whatever the mode; manga, anime and news are not', async () => {
  for (const row of [{ type: 'Light Novel' }, { type: 'رواية خفيفة' }, { format: 'NOVEL', type: 'manga' }, { type: 'manga', unit: 'novel' }]) {
    assert.equal(isBlocked({ mal_id: 901, title: 'H', section: 'manga', ...row }), true);
    assert.equal(isBlockedStorageItem({ malId: '902', title: 'H', section: 'manga', ...row }), true);
  }
  assert.equal(isBlocked({ mal_id: 903, type: 'Manga', title: 'The Novel’s Extra' }), false);
  assert.equal(isBlockedStorageItem({ title: 'A light novel gets an anime', genre: 'رواية' }), false);
  answer(() => ({ Page: { media: [{ idMal: 911, format: 'NOVEL', genres: [] }, { idMal: 912, format: 'MANGA', genres: [] }] } }));
  const rows = await onlyAllowed([{ mal_id: 911, title: 'I' }, { mal_id: 912, title: 'J' }], 'manga');
  assert.deepEqual(rows.map((row) => row.mal_id), [912]);
});

test('no account and no leftover switch can show +18 works', async () => {
  const { setCurrentUserEmail } = await import('./ownerAccount.js');
  sessionStorage.setItem('zord_adult_unlocked', '1');
  setCurrentUserEmail('someone@example.com');
  assert.equal(isBlocked({ mal_id: 951, type: 'OVA', title: 'K', genres: [{ mal_id: 12, name: 'Hentai' }] }), true);
  assert.equal(isBlockedStorageItem({ malId: '952', type: 'OVA', title: 'L', genre: 'Comedy, Erotica' }), true);
  assert.equal(isBlocked({ mal_id: 953, type: 'TV', title: 'M', rating: 'R+ - Mild Nudity', genres: [{ mal_id: 9, name: 'Ecchi' }] }), false);
  setCurrentUserEmail(null);
  sessionStorage.removeItem('zord_adult_unlocked');
});
