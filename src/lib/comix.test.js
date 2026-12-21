import test from 'node:test';
import assert from 'node:assert/strict';
import { parseComixRows, parseComixAgo } from './comix.js';

const row = (title, chapter, ago = '15m ago') => `
<div class="lrow"><a class="lrow__poster" href="/title/abc-${title.toLowerCase().replace(/\s+/g, '-')}"><img src="/images/covers/a.jpg"></a>
<div class="lrow__body"><a class="lrow__title-link" href="/title/abc-${title.toLowerCase().replace(/\s+/g, '-')}"><h3 class="lrow__title">${title}</h3></a>
<div class="lrow__meta mono"><span class="lrow__type">MANHWA</span><span class="lrow__year">2023</span>
<span class="lrow__status lrow__status--releasing">RELEASING</span><span class="lrow__ch">CH.${chapter}</span>
<span class="lrow__rating">8.3</span></div><p class="lrow__desc">A description.</p>
<div class="lrow__foot mono">${ago}</div></div></div>`;

test('parses the public Comix browse cards', () => {
  const rows = parseComixRows(`<html>${row('Magic Emperor', 951)}${row('Peerless Madam Healer', 38, '2h ago')}</html>`);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].title, 'Magic Emperor');
  assert.equal(rows[0].chapter, 951);
  assert.equal(rows[0].status, 'RELEASING');
  assert.equal(rows[0].type, 'MANHWA');
  assert.equal(rows[0].cover, 'https://comix.li/images/covers/a.jpg');
  assert.equal(rows[1].chapter, 38);
});

test('turns Comix relative times into timestamps', () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  assert.equal(parseComixAgo('15m ago', now), now - 15 * 60_000);
  assert.equal(parseComixAgo('2h ago', now), now - 2 * 3_600_000);
  assert.equal(parseComixAgo('3d ago', now), now - 3 * 86_400_000);
  assert.equal(parseComixAgo('just now', now), now);
  assert.equal(parseComixAgo('', now), null);
});
