import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSubtitlePack, detectHardcodedSubtitle, normalizeSubtitleLang, packAvailability,
} from './subtitlePack.js';
import { episodePackReady, episodePublicationState, seriesCompletion } from './episodeReleaseGate.js';

const cue = (text) => ({ start: 1, end: 2, text });

test('subtitle languages normalize aliases', () => {
  assert.equal(normalizeSubtitleLang('ara'), 'ar');
  assert.equal(normalizeSubtitleLang('English'), 'en');
  assert.equal(normalizeSubtitleLang('none'), 'raw');
});

test('a pack is complete only when RAW, Arabic and English are all present', () => {
  const complete = packAvailability({
    tracks: [{ lang: 'ar', cues: [cue('مرحبا')] }, { lang: 'en', cues: [cue('hello')] }],
  });
  assert.equal(episodePackReady({ complete: true, availability: complete }), true);
  assert.equal(episodePublicationState({ availability: complete }).ready, true);
  const missing = packAvailability({ tracks: [{ lang: 'ar', cues: [cue('مرحبا')] }] });
  assert.equal(episodePublicationState({ availability: missing }).ready, false);
  assert.deepEqual(episodePublicationState({ availability: missing }).missing, ['en']);
});

test('AI generation fills the missing language without changing cue timing', async () => {
  const translate = async (texts, target) => new Map(texts.map((text) => [text, `${target}:${text}`]));
  const pack = await buildSubtitlePack([{ lang: 'ar', cues: [cue('سلام')] }], {
    media: { kind: 'video', source: 'test' },
    translate,
  });
  assert.equal(pack.complete, true);
  assert.deepEqual(pack.generated, ['en']);
  const en = pack.byLang.get('en');
  assert.equal(en.ai, true);
  assert.equal(en.cues[0].text, 'en:سلام');
  assert.equal(en.cues[0].start, 1);
});

test('hardcoded language is detected conservatively', () => {
  assert.deepEqual(detectHardcodedSubtitle({ hardSubtitle: 'ar' }), { lang: 'ar', inferred: false, evidence: 'ar' });
  assert.equal(detectHardcodedSubtitle({}).lang, '');
});

test('series completion requires every episode pack', () => {
  const packs = {
    1: { complete: true, availability: { raw: true, ar: true, en: true } },
    2: { complete: true, availability: { raw: true, ar: true, en: true } },
  };
  assert.equal(seriesCompletion({ total: 2, packs }).complete, true);
  delete packs[2];
  assert.equal(seriesCompletion({ total: 2, packs }).complete, false);
  assert.deepEqual(seriesCompletion({ total: 2, packs }).missing, [2]);
});
