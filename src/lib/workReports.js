/**
 * "Report a problem" on a work page. A report lands in the admin's incident
 * inbox (app_error_reports) as category "report" with severity "info": the
 * agents only pick up errors, so a member's words never start one of their jobs.
 */
import { APP_VERSION } from './releaseNotes.js';
import { isOnline } from './online.js';

export const REPORT_KINDS = [
  { id: 'link', ar: 'رابط لا يعمل', en: 'A link does not work', numbered: true },
  { id: 'chapter', ar: 'فصل ناقص', en: 'A chapter is missing', numbered: true, only: 'manga' },
  { id: 'translation', ar: 'ترجمة ناقصة أو خاطئة', en: 'Missing or wrong translation', numbered: true },
  { id: 'info', ar: 'معلومات العمل خاطئة', en: 'Wrong details about the work' },
  { id: 'cover', ar: 'الغلاف أو الصور لا تظهر', en: 'Cover or pictures do not show' },
  { id: 'other', ar: 'مشكلة أخرى', en: 'Something else' },
];

const QUEUE = 'zord_work_reports';
const SENT = 'zord_work_reports_sent';
const DAY = 24 * 60 * 60 * 1000;
const PER_DAY = 15;

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full */ }
}
const text = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** The same problem in the same place shares one mark, so the inbox groups it. */
export function reportMark({ type, id, source, kind, number }) {
  return ['wr', type?.[0], source, id, kind?.slice(0, 2), number]
    .map((part) => String(part ?? '').replace(/[^A-Za-z0-9]+/g, '-'))
    .filter(Boolean).join('-').slice(0, 64);
}

export function buildReport({ type, id, source = '', title, kind, number = '', note = '', lang = 'ar', path = '/' }) {
  const what = REPORT_KINDS.find((k) => k.id === kind) || REPORT_KINDS.at(-1);
  const at = what.numbered ? text(number, 12) : '';
  const unit = type === 'manga' ? 'الفصل' : 'الحلقة';
  return {
    fingerprint: reportMark({ type, id, source, kind: what.id, number: at }),
    category: 'report',
    severity: 'info',
    message: [text(title, 160), what.ar, at && `${unit} ${at}`].filter(Boolean).join(' · '),
    route: path,
    url: typeof window === 'undefined' ? '' : `${window.location.origin}${path}`,
    app_version: APP_VERSION,
    language: lang,
    user_agent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
    online: true,
    context: { workType: type, workId: String(id), kind: what.id, number: at, note: text(note, 500) },
    last_seen: new Date().toISOString(),
  };
}

async function insert(report) {
  const { supabase } = await import('@/api/base44Client');
  const { data } = await supabase.auth.getSession();
  const { error } = await supabase.from('app_error_reports').insert({ ...report, user_id: data?.session?.user?.id || null });
  if (error) throw error;
}

function recent() {
  const now = Date.now();
  return Object.fromEntries(Object.entries(read(SENT, {})).filter(([, at]) => now - at < DAY));
}

/** Returns "sent", "saved" (goes out once connected), "again" or "limit". Throws if the server refused it. */
export async function sendWorkReport(details, send = insert) {
  const report = buildReport(details);
  const sent = recent();
  if (sent[report.fingerprint]) return 'again';
  if (Object.keys(sent).length >= PER_DAY) return 'limit';
  let result = 'sent';
  if (isOnline()) await send(report);
  else { write(QUEUE, [...read(QUEUE, []), report]); result = 'saved'; }
  write(SENT, { ...sent, [report.fingerprint]: Date.now() });
  return result;
}

let flushing = false;
/** Sends what was written without a connection. Whatever fails stays for the next time. */
export async function flushWorkReports(send = insert) {
  if (flushing || !isOnline() || !read(QUEUE, []).length) return 0;
  flushing = true;
  let done = 0;
  try {
    for (const report of read(QUEUE, [])) {
      await send(report);
      done += 1;
      write(QUEUE, read(QUEUE, []).filter((r) => r.fingerprint !== report.fingerprint));
    }
  } catch { /* still offline, or refused for now */ } finally { flushing = false; }
  return done;
}
