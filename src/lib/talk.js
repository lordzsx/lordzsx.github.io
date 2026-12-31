// The discussion of each episode and chapter. The rules, above all "closed until
// you get there", are enforced in supabase/migrations/20261231100000_talk.sql.
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '@/api/base44Client';
import { currentAccountId } from './accountScope';
import { getMarks, saveMarksNow, setMark } from './readMarks';
import { furthest } from './talkCore';

const OPEN = 'zord_talk_open';
const CHANGED = 'zord_talk_changed';

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(`talk_${name}`, args);
  if (error) throw error;
  return data;
}
const place = (type, work) => ({ p_type: type, p_work: String(work) });

export const reachedIn = (type, work) => furthest(getMarks(type, String(work)));

// ── is it on? ────────────────────────────────────────────────────────────────
// Until the database has the talk functions, nothing of this shows in the app.
let ready = false;
let asked = null;
const subs = new Set();
const setReady = () => { if (ready) return; ready = true; subs.forEach((f) => f()); };

/** Numbers of comments: [{ n, count }], or null when discussions cannot be reached. */
export async function talkCounts(type, work) {
  if (!currentAccountId()) return null;
  try {
    const rows = await rpc('counts', place(type, work));
    setReady();
    return rows || [];
  } catch { return null; }
}

/** True once the discussions are known to work here. */
export function useTalkReady() {
  const on = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => ready);
  useEffect(() => {
    if (!on && !asked) asked = talkCounts('anime', '0').finally(() => { asked = null; });
  }, [on]);
  return on && !!currentAccountId();
}

// ── reading and writing ─────────────────────────────────────────────────────
/** One discussion. A mark made a moment ago may still be on its way, so it is sent before giving up. */
export async function loadTalk(type, work, number) {
  const ask = () => rpc('list', { ...place(type, work), p_number: number });
  let talk = await ask();
  if (talk.locked && reachedIn(type, work) >= number) {
    await saveMarksNow(type, String(work));
    talk = await ask();
  }
  return talk;
}
export function markReached(type, work, number) { setMark(type, String(work), number, true); }

export async function addComment({ type, work, number, body, parent = null }) {
  const id = await rpc('add', { ...place(type, work), p_number: number, p_body: body, p_parent: parent });
  told(type, work);
  return id;
}
export const likeComment = (id, on) => rpc('like', { p_id: id, p_on: on });
export async function removeComment(type, work, id) { await rpc('remove', { p_id: id }); told(type, work); }
export const reportComment = (id) => rpc('report', { p_id: id });

const told = (type, work) => window.dispatchEvent(new CustomEvent(CHANGED, { detail: { type, work: String(work) } }));

/** What went wrong, for the member. */
export function talkError(error, lang) {
  const L = (ar, en) => (lang === 'en' ? en : ar);
  const text = String(error?.message || '');
  if (text.includes('talk_slow')) return L('كتبت كثيرًا في وقت قصير. انتظر دقيقة', 'You wrote a lot in a short time. Wait a minute');
  if (text.includes('talk_gone')) return L('حُذف التعليق الذي ترد عليه', 'The comment you are answering was deleted');
  if (text.includes('talk_locked')) return L('هذا النقاش مقفل حتى تصل إليه', 'This discussion is locked until you get there');
  if (text.includes('not_allowed')) return L('لا يمكن تنفيذ هذا الآن', 'This cannot be done right now');
  return L('تعذر الاتصال. حاول مرة أخرى', 'Could not connect. Try again');
}

// ── opening it from anywhere ────────────────────────────────────────────────
/** @param {{ type: 'anime'|'manga', work: string, number: number, title?: string, last?: number }} talk */
export function openTalk(talk) { window.dispatchEvent(new CustomEvent(OPEN, { detail: { ...talk, work: String(talk.work) } })); }
const listen = (name) => (run) => {
  const on = (e) => run(e.detail);
  window.addEventListener(name, on);
  return () => window.removeEventListener(name, on);
};
export const onTalkOpen = listen(OPEN);
export const onTalkChange = listen(CHANGED);
