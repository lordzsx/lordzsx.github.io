// One live line per open tab: new messages, alerts and calls arrive on
// user:<id>. Also keeps the unread numbers and tells friends I am here.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import * as api from './api';

let me = null;
let line = null;
let beat = null;
let wasUp = false;
let badge = { chats: 0, asks: 0 };
const badgeSubs = new Set();
const handlers = new Map(); // event -> Set

const emit = (event, payload) => handlers.get(event)?.forEach((h) => h(payload));
/** Something this tab did itself. */
export const announce = emit;
export function on(event, handler) {
  if (!handlers.has(event)) handlers.set(event, new Set());
  handlers.get(event).add(handler);
  return () => handlers.get(event).delete(handler);
}
/** Listen while a component is on screen, always with its latest handler. */
export function useLive(event, handler) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => on(event, (p) => latest.current(p)), [event]);
}

const setBadge = (next) => { badge = next; badgeSubs.forEach((f) => f()); };
export const useBadge = () => useSyncExternalStore((f) => { badgeSubs.add(f); return () => badgeSubs.delete(f); }, () => badge);
/** How many people wait for my answer (friends.js counts them). */
export const setAsks = (asks) => { if (asks !== badge.asks) setBadge({ ...badge, asks }); };
let timer = null;
export function refreshBadge(delay = 250) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!me) return;
    try { const b = await api.badge(); if (b && me) setBadge({ ...badge, chats: b.chats || 0 }); } catch { /* the next beat retries */ }
  }, delay);
}

const EVENTS = ['message', 'unsent', 'reaction', 'edited', 'read', 'read_self', 'chat', 'alert', 'call', 'call_state'];
export function startLive(id) {
  if (me === id) return;
  stopLive();
  me = id;
  line = api.channel(`user:${id}`);
  EVENTS.forEach((event) => line.on('broadcast', { event }, ({ payload }) => {
    emit(event, payload);
    if (['message', 'read_self', 'chat'].includes(event)) refreshBadge();
  }));
  line.subscribe((status) => {
    if (status !== 'SUBSCRIBED') return;
    if (wasUp) emit('resync'); // something may have been said while the line was down
    wasUp = true;
    refreshBadge(0);
  });
  const tick = () => { if (document.visibilityState === 'visible') refreshBadge(0); };
  document.addEventListener('visibilitychange', tick);
  const clockId = setInterval(tick, 60000);
  beat = () => { clearInterval(clockId); document.removeEventListener('visibilitychange', tick); };
}
export function stopLive() {
  if (!me) return;
  me = null; wasUp = false;
  beat?.(); beat = null;
  if (line) api.dropChannel(line);
  line = null;
  api.forgetUrls();
  setBadge({ chats: 0, asks: 0 });
}
