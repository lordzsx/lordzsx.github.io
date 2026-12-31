// Straight lines between devices (WebRTC data channels), one to each other
// device. Small messages fall back to the chat's room until a line opens, or
// for good when a network allows none, so nothing waits for it.
import { iceServers } from './ice';

const now = () => performance.now();

/**
 * @param {object} o
 * @param {object} o.room   a handle from openRoom
 * @param {string} o.id     this device in this session
 * @param {string} o.tag    what the lines are for; others are ignored
 * @param {(from: string, data: any) => void} o.onMessage  objects, or an ArrayBuffer
 * @param {(peer: string, up: boolean) => void} [o.onLine]
 */
export function openMesh({ room, id, tag, onMessage, onLine = () => {} }) {
  const peers = new Map();
  let closed = false;
  const signal = (to, data) => room.send('peer', { tag, from: id, to, ...data });

  function drop(peer) {
    const p = peers.get(peer);
    if (!p) return;
    clearTimeout(p.retry);
    p.dc?.close(); p.pc?.close();
    p.dc = null; p.pc = null;
    if (p.up) { p.up = false; onLine(peer, false); }
  }
  function wire(peer, p, dc) {
    p.dc = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => { if (p.dc !== dc) return; clearTimeout(p.retry); p.tries = 0; p.up = true; ping(peer); onLine(peer, true); };
    dc.onmessage = ({ data }) => { if (p.dc !== dc) return; let got = data; if (typeof data === 'string') { try { got = JSON.parse(data); } catch { return; } } take(peer, got); };
    dc.onclose = () => { if (p.dc === dc && !closed) again(peer, 500); };
  }
  function again(peer, after) {
    const p = peers.get(peer);
    if (!p || closed) return;
    if (p.up) { p.up = false; onLine(peer, false); }
    clearTimeout(p.retry);
    p.retry = setTimeout(() => dial(peer), after);
  }
  async function dial(peer) {
    const p = peers.get(peer);
    if (!p || closed || p.up) return;
    p.tries += 1;
    // After three failures the network is the reason: try now and then only.
    p.retry = setTimeout(() => dial(peer), p.tries < 3 ? 7000 : 45000);
    if (id > peer) { signal(peer, { knock: true }); return; } // the lower id calls
    const pc = await fresh(peer, p);
    if (!pc) return;
    wire(peer, p, pc.createDataChannel('zord'));
    await pc.setLocalDescription(await pc.createOffer());
    signal(peer, { sdp: pc.localDescription.toJSON() });
  }
  async function fresh(peer, p) {
    const old = p.pc;
    const servers = await iceServers();
    if (closed || peers.get(peer) !== p || p.pc !== old) return null;
    p.dc = null; old?.close();
    const pc = new RTCPeerConnection({ iceServers: servers });
    p.pc = pc; p.ice = [];
    pc.onicecandidate = ({ candidate }) => { if (candidate) signal(peer, { ice: candidate.toJSON() }); };
    pc.ondatachannel = ({ channel }) => { if (p.pc === pc) wire(peer, p, channel); };
    pc.onconnectionstatechange = () => { if (p.pc === pc && pc.connectionState === 'failed') again(peer, 300); };
    return pc;
  }
  async function hear(d) {
    if (closed || d.tag !== tag || d.to !== id || !d.from) return;
    if ('m' in d) { take(d.from, d.m); return; }
    connect(d.from);
    const p = peers.get(d.from);
    if (d.knock) { if (id < d.from && !p.up) { clearTimeout(p.retry); await dial(d.from); } return; }
    if (d.sdp?.type === 'offer') {
      const pc = await fresh(d.from, p);
      if (!pc) return;
      await pc.setRemoteDescription(d.sdp);
      await flush(p, pc);
      await pc.setLocalDescription(await pc.createAnswer());
      signal(d.from, { sdp: pc.localDescription.toJSON() });
    } else if (d.sdp?.type === 'answer' && p.pc?.signalingState === 'have-local-offer') {
      const { pc } = p;
      await pc.setRemoteDescription(d.sdp);
      await flush(p, pc);
    } else if (d.ice) {
      if (p.pc?.remoteDescription) await p.pc.addIceCandidate(d.ice).catch(() => {});
      else (p.ice ||= []).push(d.ice);
    }
  }
  const flush = async (p, pc) => { for (const c of (p.ice || []).splice(0)) await pc.addIceCandidate(c).catch(() => {}); };
  room.on('peer', (d) => { hear(d).catch(() => {}); });

  /* How long a message takes: half of the quickest recent round trip. */
  const ping = (peer) => post(peer, { ping: now() });
  function take(peer, data) {
    const p = peers.get(peer);
    if (!data || typeof data !== 'object') return;
    if ('ping' in data) { post(peer, { pong: data.ping }); return; }
    if ('pong' in data) {
      if (!p) return;
      p.trips = [...(p.trips || []).slice(-5), now() - data.pong];
      return;
    }
    onMessage(peer, data);
  }
  const beat = setInterval(() => peers.forEach((_, peer) => ping(peer)), 3000);

  function connect(peer) {
    if (closed || peer === id || peers.has(peer)) return;
    peers.set(peer, { tries: 0, up: false, ice: [] });
    ping(peer);
    dial(peer).catch(() => {});
  }
  function post(peer, data) {
    const p = peers.get(peer);
    if (p?.up && p.dc?.readyState === 'open') p.dc.send(JSON.stringify(data));
    else signal(peer, { m: data });
  }
  return {
    connect,
    forget(peer) { drop(peer); peers.delete(peer); },
    send(data, to) { if (to) post(to, data); else peers.forEach((_, peer) => post(peer, data)); },
    /** The open channel itself, for file data. */
    line: (peer) => (peers.get(peer)?.up ? peers.get(peer).dc : null),
    isUp: (peer) => !!peers.get(peer)?.up,
    /** Seconds a message from this device takes to arrive. */
    delay: (peer) => { const t = peers.get(peer)?.trips; return t?.length ? Math.min(1, Math.min(...t) / 2000) : 0.06; },
    close() { closed = true; clearInterval(beat); [...peers.keys()].forEach(drop); peers.clear(); },
  };
}
