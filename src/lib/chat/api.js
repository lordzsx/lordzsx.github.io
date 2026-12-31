// Everything the chat pages ask the database. The rules live in
// supabase/migrations/20261224070000_social.sql; nothing here is a guard.
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '@/api/base44Client';

const BUCKET = 'social-media';
const out = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { code: error.code }); return data; };
const rpc = async (name, args) => out(await supabase.rpc(`social_${name}`, args));
const table = (name) => supabase.from(`social_${name}`);
const PERSON = 'user_id, handle, display_name, avatar_url';

// Automatic accounts of the closed posts section: they are not people to talk to.
const AI_HANDLES = new Set(['nabd', 'mawid', 'laghz', 'sadara', 'dhikra', 'majlis']);
const isAi = (row) => AI_HANDLES.has(String(row?.author?.handle || row?.person?.handle || row?.handle || '').toLowerCase());
const noAi = (rows) => (Array.isArray(rows) ? rows.filter((row) => !isAi(row)) : rows);

/* accounts */
export const loadMe = async (id) => {
  const [me, settings] = await Promise.all([
    table('profiles').select('*').eq('user_id', id).maybeSingle().then(out),
    table('settings').select('*').eq('user_id', id).maybeSingle().then(out),
  ]);
  return me ? { ...me, settings } : null;
};
export const join = (p) => rpc('join', { p_handle: p.handle, p_name: p.name, p_private: false, p_avatar: p.avatar || null });
export const saveProfile = async (id, patch) => out(await table('profiles').update(patch).eq('user_id', id).select().single());
export const saveSettings = async (id, patch) => out(await table('settings').update(patch).eq('user_id', id).select().single());
export const search = async (q) => noAi(await rpc('search', { p_q: q }));
export const profileByHandle = async (handle) => out(await table('profiles').select('*').eq('handle', handle).maybeSingle());
export const relation = (id) => rpc('relation', { p_user: id });
export const follow = (id) => rpc('follow', { p_user: id });
export const accept = (id) => rpc('accept', { p_user: id });
export const unfollow = async (me, id) => out(await table('follows').delete().eq('follower_id', me).eq('followee_id', id));
export const removeFollower = async (me, id) => out(await table('follows').delete().eq('follower_id', id).eq('followee_id', me));
/** Every link between me and others, both ways: [{ person, out, back }]; see friends.js. */
export const links = async (me) => {
  const side = (mine, other) => /** @type {any} */ (table)('follows').select(`status, person:social_profiles!social_follows_${other}_fkey(${PERSON})`)
    .eq(mine, me).order('created_at', { ascending: false }).limit(500).then(out);
  const [sent, got] = await Promise.all([side('follower_id', 'followee_id'), side('followee_id', 'follower_id')]);
  const all = new Map();
  const put = (row, way) => { if (row.person && !isAi(row.person)) { const id = row.person.user_id; all.set(id, { person: row.person, out: null, back: null, ...all.get(id), [way]: row.status }); } };
  got.forEach((r) => put(r, 'back')); sent.forEach((r) => put(r, 'out'));
  return [...all.values()];
};
export const block = async (me, id) => out(await table('blocks').insert({ blocker_id: me, blocked_id: id }));
export const unblock = async (me, id) => out(await table('blocks').delete().eq('blocker_id', me).eq('blocked_id', id));
export const blocked = async () => out(await table('blocks').select(`person:social_profiles!social_blocks_blocked_id_fkey(${PERSON})`).limit(200))
  .map((r) => r.person).filter(Boolean);

/* chat */
export const chatList = () => rpc('chat_list');
export const openChat = (id) => rpc('open_chat', { p_user: id });
export const messages = async (chat, before, limit = 40) => {
  let q = table('messages').select('*').eq('chat_id', chat).order('created_at', { ascending: false }).limit(limit);
  if (before) q = q.lt('created_at', before);
  return out(await q).reverse();
};
/** Words in my messages. The chats are named so that the database can use its index. */
export const findMessages = async (q, chats, limit = 40) => {
  const words = q.replace(/[%_\\*]/g, ' ').trim();
  if (words.length < 2 || !chats.length) return [];
  return out(await table('messages').select('id, chat_id, sender_id, body, created_at').in('chat_id', chats.slice(0, 60)).is('deleted_at', null).ilike('body', `%${words}%`)
    .order('created_at', { ascending: false }).limit(limit));
};
export const messageTime = async (id) => out(await table('messages').select('created_at').eq('id', id).maybeSingle())?.created_at;
/** Pictures, files or links of a chat, newest first. */
export const shared = async (chat, what, before) => {
  let q = table('messages').select('*').eq('chat_id', chat).is('deleted_at', null).order('created_at', { ascending: false }).limit(60);
  q = what === 'links' ? q.eq('kind', 'text').ilike('body', '%http%://%') : q.in('kind', what === 'files' ? ['file'] : ['image', 'video']);
  if (before) q = q.lt('created_at', before);
  return out(await q);
};
export const send = (m) => rpc('send', { p_id: m.id, p_chat: m.chat_id, p_kind: m.kind, p_body: m.body || null, p_media: m.media || null, p_reply: m.reply_to || null });
export const unsend = (id) => rpc('unsend', { p_id: id });
export const react = (id, emoji) => rpc('react', { p_id: id, p_emoji: emoji || null });
export const edit = (id, body) => rpc('edit', { p_id: id, p_body: body });
export const markRead = (chat) => rpc('read', { p_chat: chat });
export const setChat = (chat, action) => rpc('chat_set', { p_chat: chat, p_action: action });
export const createGroup = (name, users) => rpc('group_create', { p_name: name, p_users: users });
export const setGroup = (chat, action, extra = {}) => rpc('group_set', { p_chat: chat, p_action: action, p_user: extra.user || null, p_name: extra.name || null });
export const groupMembers = (chat) => rpc('group_members', { p_chat: chat });
export const badge = () => rpc('badge');

/* alerts, reports */
export const readAlerts = async () => out(await table('alerts').update({ read_at: new Date().toISOString() }).is('read_at', null));
export const report = (r) => rpc('report', { p_kind: r.kind, p_target: r.target, p_item: r.item || null, p_reason: r.reason, p_details: r.details || null });
export const openReports = () => rpc('reports_open');
export const moderate = (id, remove) => rpc('moderate', { p_report: id, p_remove: remove });

/* calls */
export const callStart = (chat, kind) => rpc('call_start', { p_chat: chat, p_kind: kind });
export const callSet = (id, action, device) => rpc('call_set', { p_call: id, p_action: action, p_device: device });
/** End a call from a page that is closing. */
export function callEndNow(id, device) {
  const token = supabase.realtime.accessTokenValue;
  if (!token) return;
  fetch(`${SUPABASE_URL}/rest/v1/rpc/social_call_set`, {
    method: 'POST', keepalive: true, headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_call: id, p_action: 'end', p_device: device }),
  }).catch(() => {});
}
export const callRinging = () => rpc('call_ringing');

/* files */
export async function upload(path, blob, type) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: type || blob.type || 'application/octet-stream', cacheControl: '31536000' });
  if (error) throw new Error(/row-level|403|unauthorized/i.test(`${error.message} ${error.statusCode}`) ? 'no_room' : error.message);
  return path;
}
export async function removeFiles(paths) {
  const list = paths.filter(Boolean);
  if (list.length) await supabase.storage.from(BUCKET).remove(list).catch(() => {});
}
const LIFE = 6 * 3600;
const urls = new Map(); // path -> { url, until }
let queue = null;
/** A private link to a file, valid for six hours. Requests made together travel together. */
export function fileUrl(path) {
  const hit = urls.get(path);
  if (hit && hit.until > Date.now()) return Promise.resolve(hit.url);
  if (!queue) {
    const batch = { paths: new Set() };
    batch.done = new Promise((resolve) => { setTimeout(resolve, 15); }).then(async () => {
      queue = null;
      const rows = out(await supabase.storage.from(BUCKET).createSignedUrls([...batch.paths], LIFE));
      rows.forEach((r) => { if (r.signedUrl) urls.set(r.path, { url: r.signedUrl, until: Date.now() + (LIFE - 600) * 1000 }); });
    });
    queue = batch;
  }
  queue.paths.add(path);
  return queue.done.then(() => { const now = urls.get(path); if (!now) throw new Error('not_found'); return now.url; });
}
export const knownUrl = (path) => urls.get(path)?.url || null;
export const rememberUrl = (path, url) => urls.set(path, { url, until: Date.now() + 86400000 });
export const forgetUrls = () => urls.clear();

export const storage = () => rpc('storage');
/** Drop files of mine that nothing shows any more. */
export async function sweepFiles() {
  const { used, limit, stale } = await storage();
  if (stale.length) await removeFiles(stale);
  return { used, limit };
}
/** Leave for good: files first, because afterwards nothing says whose they were. */
export async function leave(me) {
  for (const root of [`post/${me}`]) {
    for (;;) {
      const names = out(await supabase.storage.from(BUCKET).list(root, { limit: 100 }));
      if (!names.length) break;
      out(await supabase.storage.from(BUCKET).remove(names.map((f) => `${root}/${f.name}`)));
    }
  }
  const sent = out(await table('messages').select('media').eq('sender_id', me).not('media', 'is', null).limit(1000));
  await removeFiles(sent.flatMap((m) => [m.media.path, m.media.poster]));
  await rpc('leave');
}

/** A new profile picture, kept with the account's other public pictures. */
export async function uploadAvatar(me, blob) {
  const path = `${me}/chat-${Date.now()}.webp`;
  out(await supabase.storage.from('public-files').upload(path, blob, { contentType: blob.type }));
  return supabase.storage.from('public-files').getPublicUrl(path).data.publicUrl;
}

/* live and server function */
export const channel = (topic, options = {}) => supabase.channel(topic, { config: { private: true, ...options } });
export const dropChannel = (ch) => supabase.removeChannel(ch);
export async function fn(action, body = {}) {
  const { data, error } = await supabase.functions.invoke('social', { body: { action, ...body } });
  if (error) throw error;
  return data;
}
export const savePush = (s, lang) => rpc('push_save', { p_endpoint: s.endpoint, p_p256dh: s.keys.p256dh, p_auth: s.keys.auth, p_lang: lang });
export const myPush = async () => out(await table('push').select('endpoint'));
export const dropPush = async (endpoint) => out(await table('push').delete().eq('endpoint', endpoint));
