/**
 * Subtitle parsing for the custom subtitle renderer (.srt, .vtt, .ass/.ssa).
 * Cues are drawn by the player itself so size, colour, background opacity,
 * vertical position and a +/- sync delay can all be changed live.
 */
export interface Cue { start: number; end: number; text: string }

const toSec = (h: string, m: string, s: string, ms = '0') => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0').slice(0, 3)) / 1000;

function parseSrtVtt(text: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = text.replace(/^﻿/, '').replace(/\r/g, '').split(/\n{2,}/);
  const re = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;
  for (const b of blocks) {
    const lines = b.split('\n');
    const i = lines.findIndex((l) => re.test(l));
    if (i < 0) continue;
    const m = lines[i].match(re)!;
    const body = lines.slice(i + 1).join('\n')
      .replace(/<\/?(?:i|b|u|font|c|v)[^>]*>/gi, '')
      .replace(/\{\\[^}]*\}/g, '')
      .trim();
    if (!body) continue;
    cues.push({ start: toSec(m[1] || '0', m[2], m[3], m[4]), end: toSec(m[5] || '0', m[6], m[7], m[8]), text: body });
  }
  return cues;
}

function parseAss(text: string): Cue[] {
  const cues: Cue[] = [];
  let format: string[] | null = null;
  let inEvents = false;
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (/^\[events\]/i.test(line)) { inEvents = true; continue; }
    if (/^\[/.test(line)) { inEvents = false; continue; }
    if (!inEvents) continue;
    if (/^format:/i.test(line)) { format = line.slice(7).split(',').map((x) => x.trim().toLowerCase()); continue; }
    if (!/^dialogue:/i.test(line) || !format) continue;
    const parts = line.slice(9).split(',');
    const textIdx = format.indexOf('text');
    const fields = [...parts.slice(0, textIdx), parts.slice(textIdx).join(',')];
    const get = (k: string) => (fields[format!.indexOf(k)] || '').trim();
    const t = (v: string) => { const m = v.match(/(\d+):(\d{2}):(\d{2})[.:](\d{1,3})/); return m ? toSec(m[1], m[2], m[3], m[4].padEnd(2, '0') + '0') : 0; };
    const body = get('text')
      .replace(/\{[^}]*\}/g, '')     // override tags {\an8\i1}
      .replace(/\\N/gi, '\n')
      .replace(/\\h/g, ' ')
      .trim();
    // drawing commands (\p1) leave only coordinates behind — skip those
    if (!body || /^m\s+-?\d/.test(body)) continue;
    cues.push({ start: t(get('start')), end: t(get('end')), text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

export function parseSubtitles(text: string, filename = ''): Cue[] {
  if (/\.(ass|ssa)$/i.test(filename) || /^\s*\[script info\]/i.test(text)) return parseAss(text);
  return parseSrtVtt(text);
}

/** Cues showing at time t, shifted by `delaySeconds` (positive = later). */
export function activeCues(cues: Cue[], t: number, delaySeconds: number): Cue[] {
  const at = t - delaySeconds;
  // cues are short lists (a few thousand at most): a linear scan per frame is fine
  return cues.filter((c) => c.start <= at && c.end >= at);
}

export const guessLangFromText = (name: string, text: string): 'ar' | 'en' => {
  if (/(^|[._\-\s[(])(ar|ara|arabic|عربي)([._\-\s\])]|$)/i.test(name)) return 'ar';
  if (/(^|[._\-\s[(])(en|eng|english)([._\-\s\])]|$)/i.test(name)) return 'en';
  return /[؀-ۿ]/.test(text.slice(0, 4000)) ? 'ar' : 'en';
};
