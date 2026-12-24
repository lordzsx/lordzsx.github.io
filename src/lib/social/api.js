// Everything the social pages ask the database. The rules live in
// supabase/migrations/20261224070000_social.sql; nothing here is a guard.
import { supabase } from '@/api/base44Client';

const BUCKET = 'social-media';
const out = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { code: error.code }); return data; };
const rpc = async (name, args) => out(await supabase.rpc(`social_${name}`, args));
const table = (name) => supabase.from(`social_${name}`);
const PERSON = 'user_id, handle, display_name, avatar_url';

/* accounts */
export const loadMe = async (id) => {
  const [me, settings] = await Promise.all([
    table('profiles').select('*').eq('user_id', id).maybeSingle().then(out),
    table('settings').select('*').eq('user_id', id).maybeSingle().then(out),
  ]);
  return me ? { ...me, settings } : null;
};
export const join = (p) => rpc('join', { p_handle: p.handle, p_name: p.name, p_private: p.isPrivate, p_avatar: p.avatar || null });
export const saveProfile = async (id, patch) => out(await table('profiles').update(patch).eq('user_id', id).select().single());
export const saveSettings = async (id, patch) => out(await table('settings').update(patch).eq('user_id', id).select().single());
export const search = (q) => rpc('search', { p_q: q });
export const profileByHandle = async (handle) => out(await table('profiles').select('*').eq('handle', handle).maybeSingle());
export const relation = (id) => rpc('relation', { p_user: id });
export const follow = (id) => rpc('follow', { p_user: id });
export const accept = (id) => rpc('accept', { p_user: id });
export const unfollow = async (me, id) => out(await table('follows').delete().eq('follower_id', me).eq('followee_id', id));
export const removeFollower = async (me, id) => out(await table('follows').delete().eq('follower_id', id).eq('followee_id', me));
export const people = async (id, side) => {
  const [mine, other] = side === 'followers' ? ['followee_id', 'follower_id'] : ['follower_id', 'followee_id'];
  const rows = out(await table('follows').select(`created_at, person:social_profiles!social_follows_${other}_fkey(${PERSON})`)
    .eq(mine, id).eq('status', 'accepted').order('created_at', { ascending: false }).limit(200));
  return rows.map((r) => r.person).filter(Boolean);
};
/** Friends: people who follow me and whom I follow. */
export const friends = async (me) => {
  const [followers, following] = await Promise.all([people(me, 'followers'), people(me, 'following')]);
  const ids = new Set(followers.map((p) => p.user_id));
  return following.filter((p) => ids.has(p.user_id));
};
export const requests = async (me) => out(await table('follows')
  .select(`person:social_profiles!social_follows_follower_id_fkey(${PERSON})`).eq('followee_id', me).eq('status', 'pending').limit(100))
  .map((r) => r.person).filter(Boolean);
export const block = async (me, id) => out(await table('blocks').insert({ blocker_id: me, blocked_id: id }));
export const unblock = async (me, id) => out(await table('blocks').delete().eq('blocker_id', me).eq('blocked_id', id));
export const blocked = async () => out(await table('blocks').select(`person:social_profiles!social_blocks_blocked_id_fkey(${PERSON})`).limit(200))
  .map((r) => r.person).filter(Boolean);

/* chat */
export const chatList = () => rpc('chat_list');
export const openChat = (id) => rpc('open_chat', { p_user: id });
export const messages = async (chat, before) => {
  let q = table('messages').select('*').eq('chat_id', chat).order('created_at', { ascending: false }).limit(40);
  if (before) q = q.lt('created_at', before);
  return out(await q).reverse();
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

/* posts */
export const feed = (o) => rpc('feed', { p_kind: o.kind || null, p_scope: o.scope || 'home', p_before: o.before || null, p_limit: o.limit || 12, p_post: o.post || null });
/** Posts under a tag, about a title, or the most engaging: { tag, work, sort: new|day|week|all, skip }. */
export const browse = (o) => rpc('browse', { p_tag: o.tag || null, p_work: o.work || null, p_sort: o.sort || 'new', p_skip: o.skip || 0, p_limit: o.limit || 12 });
/** Reels and videos: { q } words, { sound } an exact sound name, or { saved } mine to watch later. */
export const clips = (o) => rpc('clips', { p_q: o.q || null, p_sound: o.sound || null, p_saved: !!o.saved, p_kind: o.kind || null, p_skip: o.skip || 0, p_limit: o.limit || 12 });
export const sounds = (q) => rpc('sounds', { p_q: q || null });
export const savedIds = async () => out(await table('saves').select('post_id').order('created_at', { ascending: false }).limit(1000)).map((r) => r.post_id);
export const save = async (id, on) => {
  if (on) { const { error } = await table('saves').insert({ post_id: id }); if (error && error.code !== '23505') out({ error }); return; }
  out(await table('saves').delete().eq('post_id', id));
};
export const trends = () => rpc('trends');
export const addPost = async (p) => out(await table('posts').insert({ id: p.id, kind: p.kind, body: p.body || '', media: p.media || [], work: p.work || null, ...(p.spoiler ? { spoiler: true } : {}), ...(p.title ? { title: p.title } : {}), ...(p.sound ? { sound: p.sound } : {}), ...(p.can_save === false ? { can_save: false } : {}) }));
export const deletePost = async (p) => { out(await table('posts').delete().eq('id', p.id)); await removeFiles(p.media.flatMap((m) => [m.path, m.poster])); };
export const like = async (id, on) => {
  if (on) { const { error } = await table('likes').insert({ post_id: id }); if (error && error.code !== '23505') out({ error }); return; }
  out(await table('likes').delete().eq('post_id', id));
};
export const comments = async (id) => out(await table('comments').select(`*, author:social_profiles!social_comments_user_id_fkey(${PERSON})`)
  .eq('post_id', id).order('created_at', { ascending: false }).limit(100));
export const addComment = async (id, body) => out(await table('comments').insert({ post_id: id, body }).select().single());
export const deleteComment = async (id) => out(await table('comments').delete().eq('id', id));
export const watch = (id, ms, done) => rpc('watch', { p_post: id, p_ms: Math.round(ms), p_done: done });
export const storyViewers = (id) => rpc('story_viewers', { p_post: id });
export const postStats = (id) => rpc('post_stats', { p_post: id });

/* alerts, reports */
export const alerts = async () => out(await table('alerts')
  .select(`*, actor:social_profiles!social_alerts_actor_id_fkey(${PERSON})`).order('created_at', { ascending: false }).limit(60));
export const readAlerts = async () => out(await table('alerts').update({ read_at: new Date().toISOString() }).is('read_at', null));
export const report = (r) => rpc('report', { p_kind: r.kind, p_target: r.target, p_item: r.item || null, p_reason: r.reason, p_details: r.details || null });
export const openReports = () => rpc('reports_open');
export const moderate = (id, remove) => rpc('moderate', { p_report: id, p_remove: remove });

/* calls */
export const callStart = (chat, kind) => rpc('call_start', { p_chat: chat, p_kind: kind });
export const callSet = (id, action, device) => rpc('call_set', { p_call: id, p_action: action, p_device: device });
export const callRinging = () => rpc('call_ringing');

/* files */
export async function upload(path, blob, type) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: type || blob.type || 'application/octet-stream', cacheControl: '31536000' });
  if (error) throw new Error(/row-level|403|unauthorized/i.test(`${error.message} ${error.statusCode}`) ? 'no_room' : /too large|exceeded|413/i.test(`${error.message} ${error.statusCode}`) ? 'too_big' : error.message);
  return path;
}
export async function removeFiles(paths) {
  const list = paths.filter(Boolean);
  if (list.length) await supabase.storage.from(BUCKET).remove(list).catch(() => {});
}
const LIFE = 6 * 3600;
const links = new Map(); // path -> { url, until }
let queue = null;
/** A private link to a file, valid for six hours. Requests made together travel together. */
export function fileUrl(path) {
  const hit = links.get(path);
  if (hit && hit.until > Date.now()) return Promise.resolve(hit.url);
  if (!queue) {
    const batch = { paths: new Set() };
    batch.done = new Promise((resolve) => { setTimeout(resolve, 15); }).then(async () => {
      queue = null;
      const rows = out(await supabase.storage.from(BUCKET).createSignedUrls([...batch.paths], LIFE));
      rows.forEach((r) => { if (r.signedUrl) links.set(r.path, { url: r.signedUrl, until: Date.now() + (LIFE - 600) * 1000 }); });
    });
    queue = batch;
  }
  queue.paths.add(path);
  return queue.done.then(() => { const now = links.get(path); if (!now) throw new Error('not_found'); return now.url; });
}
export const knownUrl = (path) => links.get(path)?.url || null;
export const rememberUrl = (path, url) => links.set(path, { url, until: Date.now() + 86400000 });
export const forgetUrls = () => links.clear();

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
  const path = `${me}/social-${Date.now()}.webp`;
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
