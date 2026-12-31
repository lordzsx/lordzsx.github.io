// My friends, who asked me, and whom I asked. One list for every page.
import { useSyncExternalStore } from 'react';
import * as api from './api';
import { setAsks } from './live';
import { settled, sortLinks, standing } from './links';

let list = null;
let owner = null;
const subs = new Set();
const set = (next) => { list = next; setAsks(next?.asks.length || 0); subs.forEach((f) => f()); };
export const useFriends = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => list);
export const forgetFriends = () => { owner = null; set(null); };

export async function loadFriends(me) {
  owner = me;
  const all = await api.links(me);
  const ready = all.filter(settled);
  await Promise.all(ready.map((l) => api.accept(l.person.user_id).then(() => { l.back = 'accepted'; }).catch(() => {})));
  if (owner === me) set(sortLinks(all));
  return list;
}
const again = () => owner && loadFriends(owner);
/** Ask someone, or answer their ask: both are the same step from my side. */
export async function addFriend(id) {
  const now = await api.relation(id);
  if (now?.follows_me === 'pending') await api.accept(id);
  if (!now?.i_follow) await api.follow(id);
  await again();
}
/** Take back an ask, turn one down, or stop being friends. */
export async function dropFriend(me, id) {
  await Promise.all([api.unfollow(me, id), api.removeFollower(me, id)]);
  await again();
}
export const standingWith = (rel) => standing({ out: rel?.i_follow, back: rel?.follows_me });
