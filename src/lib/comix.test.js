import test from 'node:test';
import assert from 'node:assert/strict';
import { parseComixRows, parseComixAgo, selectComixCandidates } from './comix.js';

const card = (title, slug, meta, { ago = '15m ago', description = 'A description.' } = {}) => `
[![Image 1](https://comix.st/images/covers/a.jpg)](https://comix.st/title/${slug})

### [${title}](https://comix.st/title/${slug})
${meta}

${description}

${ago}
`;

test('reads the cards the reader returns for /browse', () => {
  const md = `Title: Comix - Read Comics online for free\n\nMarkdown Content:${card('Magic Emperor', 'abc-magic-emperor', '#1116 MANHWA 2023 RELEASING CH.951 22,579 8.3')}${card('Peerless Madam Healer', 'def-healer', 'OTHER 2018 FINISHED CH.38 15 7.0', { ago: '2h ago' })}`;
  const rows = parseComixRows(md);

  assert.equal(rows.length, 2);
  assert.deepEqual(
    { ...rows[0], description: undefined },
    {
      title: 'Magic Emperor',
      href: 'https://comix.st/title/abc-magic-emperor',
      cover: 'https://comix.st/images/covers/a.jpg',
      comixId: 1116,
      type: 'MANHWA',
      status: 'RELEASING',
      chapter: 951,
      year: 2023,
      score: 8.3,
      description: undefined,
      ago: '15m ago',
    },
  );
  assert.equal(rows[0].description, 'A description.');
  assert.equal(rows[1].chapter, 38);
  assert.equal(rows[1].status, 'FINISHED');
  assert.equal(rows[1].ago, '2h ago');
});

test('reads a card whose meta line follows a blank line, as the search page has', () => {
  const [row] = parseComixRows(card('Solo Leveling', 'emqg8-solo-leveling', '\n#392 MANHWA 2024 RELEASING CH.200 33,321 8.9', { ago: '3d ago' }));
  assert.equal(row.chapter, 200);
  assert.equal(row.status, 'RELEASING');
  assert.equal(row.comixId, 392);
  assert.equal(row.ago, '3d ago');
});

test('reads a lone result whose card has no cover line', () => {
  const md = `Markdown Content:\n### [Overgeared](https://comix.st/title/eqr1e-overgeared)\n#1 MANHWA 2020 RELEASING CH.353 35,463 8.9\n\nGrid finds an item.\n\n1w ago`;
  const [row] = parseComixRows(md);
  assert.equal(row.title, 'Overgeared');
  assert.equal(row.cover, '');
  assert.equal(row.chapter, 353);
  assert.equal(row.ago, '1w ago');
});

test('reads a card without an id, a year or a rating', () => {
  const [row] = parseComixRows(card('Nameless', 'xyz-nameless', 'MANGA FINISHED CH.7'));
  assert.equal(row.comixId, null);
  assert.equal(row.year, null);
  assert.equal(row.chapter, 7);
  assert.equal(row.type, 'MANGA');
});

test('turns Comix relative times into timestamps', () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  assert.equal(parseComixAgo('15m ago', now), now - 15 * 60_000);
  assert.equal(parseComixAgo('2h ago', now), now - 2 * 3_600_000);
  assert.equal(parseComixAgo('3d ago', now), now - 3 * 86_400_000);
  assert.equal(parseComixAgo('just now', now), now);
  assert.equal(parseComixAgo('', now), null);
});

test('picks the works Comix should be asked about, oldest first', () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const day = 24 * 60 * 60 * 1000;
  const items = [
    { id: 'fresh', title: 'Checked a minute ago', chaptersCheckedAt: new Date(now - 60_000).toISOString() },
    { id: 'never', title: 'Never checked' },
    { id: 'old', title: 'Checked yesterday', chaptersCheckedAt: new Date(now - day).toISOString() },
    { id: 'older', title: 'Checked two days ago', chaptersCheckedAt: new Date(now - 2 * day).toISOString() },
    { id: 'nameless' },
  ];
  assert.deepEqual(selectComixCandidates(items, now, 2).map((i) => i.id), ['never', 'older']);
  assert.deepEqual(selectComixCandidates(items, now, 10).map((i) => i.id), ['never', 'older', 'old']);
});
