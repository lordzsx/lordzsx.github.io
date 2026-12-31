/**
 * Reading a MyAnimeList export or an AniList list. Both become the same plain
 * entries: { section, malId, alId, title, group, progress, score (0 = not rated), day }.
 */
const STATUS = {
  current: ['يشاهد حالياً', 'يقرأ حالياً'],
  planning: ['مشاهدة لاحقاً', 'قراءة لاحقاً'],
  completed: ['مكتمل', 'مكتمل'],
  paused: ['معلّق', 'معلّق'],
  dropped: ['متروك', 'متروك'],
};
const NAMES = {
  watching: 'current', reading: 'current', current: 'current', repeating: 'current', 1: 'current',
  completed: 'completed', 2: 'completed',
  'on-hold': 'paused', onhold: 'paused', paused: 'paused', 3: 'paused',
  dropped: 'dropped', 4: 'dropped',
  'plan to watch': 'planning', 'plan to read': 'planning', planning: 'planning', 6: 'planning',
};
export const GROUPS = ['current', 'completed', 'planning', 'paused', 'dropped'];
export const statusGroup = (value) => NAMES[String(value ?? '').trim().toLowerCase()] || null;
export const statusWord = (group, section) => STATUS[group][section === 'manga' ? 1 : 0];

const decode = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&(apos|#0?39);/g, "'").replace(/&amp;/g, '&');
function field(block, name) {
  const m = block.match(new RegExp(`<${name}>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${name}>`, 'i'));
  return m ? (m[1] ?? decode(m[2] || '')).trim() : '';
}
/** MyAnimeList writes 0000-00-00 for a date it does not know. */
const realDay = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000') ? value.replace(/-00/g, '-01') : '');

/** The entries of an export file, or null when the file is something else. */
export function readMalExport(xml) {
  const text = String(xml || '');
  if (!/<myanimelist[\s>]/i.test(text)) return null;
  const out = [];
  for (const [, tag, block] of text.matchAll(/<(anime|manga)>([\s\S]*?)<\/\1>/gi)) {
    const section = tag.toLowerCase();
    const anime = section === 'anime';
    const malId = field(block, anime ? 'series_animedb_id' : 'manga_mangadb_id') || field(block, 'series_mangadb_id');
    const group = statusGroup(field(block, 'my_status'));
    if (!/^\d+$/.test(malId) || malId === '0' || !group) continue;
    out.push({
      section, malId, alId: '', group,
      title: field(block, anime ? 'series_title' : 'manga_title'),
      progress: Number(field(block, anime ? 'my_watched_episodes' : 'my_read_chapters')) || 0,
      score: Number(field(block, 'my_score')) || 0,
      day: realDay(field(block, 'my_finish_date')) || realDay(field(block, 'my_start_date')),
    });
  }
  return dropRepeats(out);
}

const pad = (n) => String(n || 1).padStart(2, '0');
export function readAniListEntry(entry, section) {
  const group = statusGroup(entry?.status);
  const media = entry?.media;
  if (!group || !media?.id) return null;
  const c = entry.completedAt;
  const day = c?.year ? `${c.year}-${pad(c.month)}-${pad(c.day)}`
    : entry.updatedAt ? new Date(entry.updatedAt * 1000).toISOString().slice(0, 10) : '';
  return { section, malId: media.idMal ? String(media.idMal) : '', alId: String(media.id), group, title: media.title?.romaji || '', progress: Number(entry.progress) || 0, score: Number(entry.score) || 0, day };
}

/** A work can sit in several lists; the first is kept. */
export function dropRepeats(entries) {
  const seen = new Set();
  return entries.filter((e) => {
    const key = `${e.section}:${e.malId || `al:${e.alId}`}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Episodes or chapters to tick: what the list says, or all of a finished work. */
export function unitsDone(entry, total) {
  const n = Math.max(entry.progress, entry.group === 'completed' ? Number(total) || 0 : 0);
  return Array.from({ length: Math.min(n, 5000) }, (_, i) => String(i + 1));
}

/** What will happen, for the summary before anything is saved. */
export function summarize(works, hasRow) {
  const count = (section) => {
    const mine = works.filter((w) => w.entry.section === section);
    return {
      total: mine.length,
      known: mine.filter((w) => hasRow(section, w.id)).length,
      groups: Object.fromEntries(GROUPS.map((g) => [g, mine.filter((w) => w.entry.group === g).length])),
    };
  };
  return { anime: count('anime'), manga: count('manga') };
}
