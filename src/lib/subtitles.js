// Subtitle helpers: SRT → WebVTT conversion and file → playable track URL.

/** Convert SubRip (.srt) text to WebVTT text. */
export function srtToVtt(srt) {
  const body = String(srt || '')
    .replace(/^﻿/, '')                          // BOM
    .replace(/\r+/g, '')
    .replace(/^\d+\s*\n(?=\d{2}:\d{2})/gm, '')        // cue numbers
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2') // 00:00:01,000 → 00:00:01.000
    .replace(/\{\\an?\d\}/g, '')                      // ASS position tags
    .trim();
  return `WEBVTT\n\n${body}\n`;
}

/** Text of a .srt/.vtt (string) → blob: URL usable in <track>. */
export function subtitleTextToUrl(text, filename = '') {
  const isVtt = /^﻿?WEBVTT/.test(text) || /\.vtt$/i.test(filename);
  const vtt = isVtt ? text : srtToVtt(text);
  return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
}

/** A local File (.srt or .vtt) → blob: URL. */
export async function subtitleFileToUrl(file) {
  return subtitleTextToUrl(await file.text(), file.name);
}

/** Guess the language of a subtitle file from its name or contents. */
export async function guessSubtitleLang(file) {
  if (/(^|[._\-\s])(ar|ara|arabic|عربي)([._\-\s]|$)/i.test(file.name)) return 'ar';
  if (/(^|[._\-\s])(en|eng|english)([._\-\s]|$)/i.test(file.name)) return 'en';
  const sample = (await file.slice(0, 4000).text()) || '';
  return /[؀-ۿ]/.test(sample) ? 'ar' : 'en';
}
