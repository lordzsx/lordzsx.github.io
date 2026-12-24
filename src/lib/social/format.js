// Pure helpers of the social pages. No browser or app imports, so they are unit-tested.

/** A handle from whatever was typed: small Latin letters, digits and _, at most 20. */
export const cleanHandle = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
export const isHandle = (text) => /^[a-z0-9_]{3,20}$/.test(text || '');

/**
 * The account's own name, unless it is only the start of the e-mail address:
 * that must not become public without the member typing it.
 */
export function suggestedName(user) {
  const name = String(user?.full_name || '').trim();
  const local = String(user?.email || '').split('@')[0].toLowerCase();
  return !name || name.includes('@') || name.toLowerCase() === local ? '' : name.slice(0, 40);
}

export function clock(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s % 60).padStart(2, '0')}`;
}

export function shortNumber(n) {
  const v = Number(n) || 0;
  if (v < 1000) return String(v);
  if (v < 1e6) return `${(Math.floor(v / 100) / 10).toString()}K`;
  return `${(Math.floor(v / 1e5) / 10).toString()}M`;
}

export function fileSize(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${Math.round(b / 1024)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}

/** Merge message rows by id, oldest first. A server row replaces the one being sent. */
export function mergeMessages(current, incoming) {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}

/** Rows with what the bubble needs: a new day above it, and whether it continues the one before. */
export function layoutMessages(messages) {
  return messages.map((m, i) => {
    const before = messages[i - 1];
    const day = new Date(m.created_at).toDateString();
    const newDay = !before || new Date(before.created_at).toDateString() !== day;
    const joined = !newDay && before.sender_id === m.sender_id && before.kind !== 'call' && m.kind !== 'call'
      && new Date(m.created_at) - new Date(before.created_at) < 180000;
    return { m, newDay, joined };
  });
}

/** One to three emoji and nothing else: shown large. */
export const onlyEmoji = (text) => /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*\s*){1,3}$/u.test(String(text || '').trim());

/** 40 bars from a decoded or recorded sound, each 0..1. */
export function toBars(levels, count = 40) {
  if (!levels?.length) return Array(count).fill(0.15);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const from = Math.floor((i * levels.length) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / count));
    let top = 0;
    for (let j = from; j < to && j < levels.length; j += 1) top = Math.max(top, levels[j]);
    out.push(top);
  }
  const max = Math.max(...out, 0.05);
  return out.map((v) => Math.round(Math.max(0.12, v / max) * 100) / 100);
}

/** The longest clip of each kind, in seconds. */
export const CLIP_SECONDS = { story: 90, reel: 1200, video: 1200 };
/**
 * How to make a clip light: the longer it is, the less each second may weigh,
 * so a minute stays sharp at about 9 MB and twenty minutes still fit in 36 MB.
 * `side` is the picture's shorter side.
 */
export function clipPlan(dur) {
  const steps = [[60, 9.5], [180, 17], [600, 28], [1200, 36]];
  let mb = steps[0][1];
  for (let i = 1; i < steps.length; i += 1) {
    const [a, x] = steps[i - 1]; const [b, y] = steps[i];
    if (dur > a) mb = x + (y - x) * Math.min(1, (dur - a) / (b - a));
  }
  const secs = Math.max(dur, 60);
  const audio = dur > 600 ? 40_000 : dur > 180 ? 64_000 : 96_000;
  const video = Math.floor((mb * 1048576 * 8 * 0.97) / secs - audio);
  const side = video >= 900_000 ? 720 : video >= 520_000 ? 540 : video >= 300_000 ? 480 : 360;
  return { bytes: (mb * 1048576 * Math.max(dur, 1)) / secs, video, audio, side, fps: dur > 180 ? 24 : 30 };
}
/** The 11 letters that name a YouTube video in any of its links, or null. */
export const youtubeId = (text) => /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/|embed\/))([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(String(text || ''))?.[1] || null;
/** A name any device accepts for a saved file. */
export const fileName = (...parts) => (parts.filter(Boolean).join(' - ').replace(/[\\/:*?"<>|#%\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Zord');

const LINK = /(https?:\/\/[^\s<>"']+)/g;
/** Text split into plain parts and links. */
export function linkParts(text) {
  return String(text || '').split(LINK).filter(Boolean).map((part) => (/^https?:\/\//.test(part) ? { href: part } : { text: part }));
}

// The same letters as social.tags_in in 20261224170000_social_topics.sql.
const TAG = /(^|[^0-9A-Za-z_&/#\u00C0-\u024F\u0621-\u064A\u0660-\u0669\u0671-\u06D3])#([0-9A-Za-z_\u00C0-\u024F\u0621-\u064A\u0660-\u0669\u0671-\u06D3\u3040-\u30FF\u4E00-\u9FFF]{2,40})/g;
/** A post's text split into plain parts, links and #tags. */
export function postParts(text) {
  return linkParts(text).flatMap((part) => {
    if (part.href) return [part];
    const out = []; let from = 0;
    for (const m of part.text.matchAll(TAG)) {
      if (/^[0-9_\u0660-\u0669]+$/.test(m[2])) continue;
      const at = m.index + m[1].length;
      if (at > from) out.push({ text: part.text.slice(from, at) });
      out.push({ tag: m[2].toLowerCase(), text: `#${m[2]}` });
      from = at + m[2].length + 1;
    }
    if (from < part.text.length) out.push({ text: part.text.slice(from) });
    return out;
  });
}
/** How a title is named in addresses and in the database: anime::21. A film is the same title as its anime entry. */
export const workKey = (w) => `${w.type === 'movie' ? 'anime' : w.type}:${w.source || ''}:${w.id}`;

const ERRORS = {
  duplicate: ['هذا المعرّف مأخوذ، جرّب غيره', 'That handle is taken, try another'],
  not_allowed: ['هذا الإجراء غير متاح', 'This is not available'],
  row_level: ['هذا الإجراء غير متاح', 'This is not available'],
  request_wait: ['انتظر حتى يقبل طلبك ثم تابع الكتابة', 'Wait for your request to be accepted before writing more'],
  dm_closed: ['هذا الحساب لا يستقبل رسائل منك', 'This account does not take messages from you'],
  calls_closed: ['الاتصال متاح بين الأصدقاء فقط، وقد يكون مغلقًا عنده', 'Calls work between friends only, and may be turned off'],
  busy: ['في مكالمة أخرى الآن', 'On another call right now'],
  call_over: ['انتهت المكالمة', 'The call is over'],
  too_fast: ['محاولات كثيرة، انتظر قليلًا', 'Too many tries, wait a moment'],
  edit_late: ['يمكن تعديل الرسالة خلال ساعة من إرسالها', 'A message can be edited for an hour after sending'],
  no_screen: ['لم تبدأ مشاركة الشاشة', 'Screen sharing did not start'],
  not_found: ['لم نجد هذا الحساب أو المحتوى', 'We could not find this account or post'],
  too_big: ['الملف أكبر من 38 ميغابايت ولم يستطع جهازك تصغيره', 'The file is larger than 38 MB and this device could not shrink it'],
  story_long: ['القصة حتى 90 ثانية', 'Stories can be up to 90 seconds'],
  too_long: ['المقطع حتى 20 دقيقة، وللأطول ضع رابط يوتيوب', 'Clips can be up to 20 minutes; for longer ones use a YouTube link'],
  stopped: ['أُلغي النشر', 'Posting was cancelled'],
  no_sound: ['هذا المقطع بلا صوت', 'This clip has no sound'],
  no_room: ['امتلأت مساحتك، احذف وسائط قديمة', 'Your space is full, delete some old media'],
  bad_media: ['تعذّر استخدام هذا الملف، جرّب ملفًا آخر', 'That file could not be used, try another'],
  group_full: ['المجموعة ممتلئة، الحد 50 عضوًا', 'The group is full, the limit is 50 members'],
  bad_video: ['تعذّر فتح هذا الفيديو على جهازك', 'This device could not open that video'],
  no_mic: ['اسمح باستخدام الميكروفون من إعدادات المتصفح', 'Allow the microphone in your browser settings'],
  no_cam: ['اسمح باستخدام الكاميرا والميكروفون من إعدادات المتصفح', 'Allow the camera and microphone in your browser settings'],
};
export function errorText(error, lang = 'ar') {
  const m = String(error?.message || error || '').toLowerCase();
  const key = m.includes('duplicate key') ? 'duplicate' : m.includes('row-level security') ? 'row_level'
    : Object.keys(ERRORS).find((k) => m.includes(k));
  const pair = ERRORS[key] || ['لم يصل الطلب، تحقق من الاتصال وحاول مرة أخرى', 'That did not go through, check your connection and try again'];
  return pair[lang === 'en' ? 1 : 0];
}
