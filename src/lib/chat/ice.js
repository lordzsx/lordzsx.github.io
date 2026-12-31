// How two devices look for a way to each other. The server answers with a relay
// when one is set up; without it the free address finders are enough for most networks.
import * as api from './api';

const FALLBACK = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
let kept = null;
export function iceServers() {
  if (kept && kept.until > Date.now()) return Promise.resolve(kept.list);
  return Promise.race([
    api.fn('ice').then((r) => {
      if (!r?.iceServers?.length) return FALLBACK;
      kept = { list: r.iceServers, until: Date.now() + 600000 };
      return kept.list;
    }),
    new Promise((resolve) => { setTimeout(resolve, 2500, FALLBACK); }),
  ]).catch(() => FALLBACK);
}
