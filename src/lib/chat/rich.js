// What a message's text means: links, *bold*, ~struck~, `code` and ||spoilers||.
// Pure, so it is unit-tested.

// No lookbehind: older iPhones cannot read it. What stands before a mark is its first group.
const EDGE = '(^|[^\\p{L}\\p{N}';
const MARKS = [
  ['link', /()(https?:\/\/[^\s<>"']+)/],
  ['spoiler', /()\|\|(?=\S)([\s\S]*?\S)\|\|/],
  ['code', /()`([^`\n]+)`/],
  ['bold', new RegExp(`${EDGE}*])\\*([^\\s*](?:[^*\\n]*[^\\s*])?)\\*(?![\\p{L}\\p{N}*])`, 'u')],
  ['strike', new RegExp(`${EDGE}~])~([^\\s~](?:[^~\\n]*[^\\s~])?)~(?![\\p{L}\\p{N}~])`, 'u')],
];

/**
 * A tree of { kind: text|link|spoiler|code|bold|strike, text?, parts? }.
 * @returns {{ kind: string, text?: string, parts?: any[] }[]}
 */
export function richParts(source) {
  const text = String(source || '');
  let first = null;
  for (const [kind, rule] of MARKS) {
    const hit = /** @type {RegExp} */ (rule).exec(text);
    const from = hit ? hit.index + hit[1].length : 0;
    if (hit && (!first || from < first.from)) first = { kind: String(kind), hit, from };
  }
  if (!first) return text ? [{ kind: 'text', text }] : [];
  const { kind, hit, from } = first;
  let whole = hit[0].slice(hit[1].length);
  if (kind === 'link') whole = whole.replace(/[.,،؛;:!?؟)\]*~|]+$/, '') || whole; // a sentence's own mark is not part of the address
  const inner = kind === 'link' ? { kind, text: whole } : kind === 'code' ? { kind, text: hit[2] } : { kind, parts: richParts(hit[2]) };
  return [...(from ? [{ kind: 'text', text: text.slice(0, from) }] : []), inner, ...richParts(text.slice(from + whole.length))];
}

const HIDDEN = '▒▒▒▒';
/** One line for lists, alerts and quotes. A spoiler stays hidden, also when the text was cut inside it. */
export function plainText(source) {
  const text = String(source || '').replace(/\|\|(?=\S)[\s\S]*?\S\|\|/g, HIDDEN);
  const cut = text.length >= 100 ? text.replace(/\|\|\S[\s\S]*$/, HIDDEN) : text;
  return MARKS.slice(2).reduce((t, [, rule]) => t.replace(new RegExp(/** @type {RegExp} */ (rule).source, 'gu'), '$1$2'), cut);
}

/** rtl or ltr, from the first letter that has a direction. */
export function textDir(text, fallback = 'rtl') {
  const m = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]|[A-Za-z\u00C0-\u02AF\u0370-\u058F\u3040-\u9FFF\uAC00-\uD7AF]/.exec(String(text || '').replace(/https?:\/\/\S+/g, ''));
  return !m ? fallback : /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/.test(m[0]) ? 'rtl' : 'ltr';
}

// GIFs and stickers always stand alone; only photos make a grid.
const moving = (m) => /\.gif$/i.test(m.media?.path || m.media?.name || '') || (m.media?.w === 511 && m.media?.h === 511) || !!m.media?.name?.startsWith('zsticker-');
const inAlbum = (m) => m.kind === 'image' && !m.deleted_at && m.local !== 'failed' && !moving(m);
/**
 * Messages, oldest first, as days holding blocks. A block is one message, or a
 * run of pictures sent together, which shows as one grid under the first one's words.
 * @returns {{ day: string, blocks: { key: string, all: any[], joined: boolean, last: boolean }[] }[]}
 */
export function layoutDays(messages) {
  const days = [];
  let before = null;
  for (const m of messages) {
    const day = new Date(m.created_at).toDateString();
    if (days[days.length - 1]?.day !== day) { days.push({ day, blocks: [] }); before = null; }
    const { blocks } = days[days.length - 1];
    const joined = !!before && before.sender_id === m.sender_id && before.kind !== 'call' && m.kind !== 'call' && Date.parse(m.created_at) - Date.parse(before.created_at) < 180000;
    const top = blocks[blocks.length - 1];
    if (joined && inAlbum(m) && !m.body && !m.reply_to && inAlbum(before) && top.all.length < 10) top.all.push(m);
    else {
      if (top) top.last = !joined;
      blocks.push({ key: m.id, all: [m], joined, last: true });
    }
    before = m;
  }
  return days;
}
/** The oldest of the `count` newest messages others wrote: where "new" starts. */
export function firstUnread(messages, me, count) {
  let left = count; let found = null;
  for (let i = messages.length - 1; i >= 0 && left > 0; i -= 1) {
    const m = messages[i];
    if (m.sender_id !== me && !m.deleted_at) { found = m.id; left -= 1; }
  }
  return found;
}
