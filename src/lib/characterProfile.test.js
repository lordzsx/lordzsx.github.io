import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCharacterData, parseCharacterStats } from './characterProfile.js';

test('character facts are parsed from MAL prose', () => {
  const stats = parseCharacterStats(
    'Affiliations: Straw Hat Pirates; Age: 19; Height: 174 cm; Weight: 63 kg; Birthday: May 5; Blood type: F',
  );
  assert.deepEqual(stats, {
    age: '19',
    height: '174 cm',
    weight: '63 kg',
    birthday: 'May 5',
    bloodType: 'F',
    affiliation: 'Straw Hat Pirates',
    occupation: '',
    rank: '',
  });
});

test('merged character data keeps the larger favourite count and the MAL bio', () => {
  const merged = mergeCharacterData(
    { mal_id: 40, name: 'Monkey D. Luffy', favorites: 36000, about: 'AniList bio' },
    { name: 'Monkey D. Luffy', favorites: 120000, about: 'Height: 174 cm' },
  );
  assert.equal(merged.favorites, 120000);
  assert.equal(merged.about, 'Height: 174 cm');
  assert.equal(merged.stats.height, '174 cm');
});
