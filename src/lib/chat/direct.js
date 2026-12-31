// Large files go straight from one device to the other over WebRTC while both
// are in the chat. The server never holds them, so there is no size limit of
// its own and nothing stays in the history.
import { useSyncExternalStore } from 'react';
import { openMesh } from './peer';
import { openRoom } from './room';

const PIECE = 64 * 1024;
const FULL = 4 * 1024 * 1024; // let the line empty before adding more
const BLOCK = 256; // pieces joined into one Blob, so a phone keeps them on disk
export const MAX_DIRECT = 2 * 1024 * 1024 * 1024;
const DEVICE = crypto.randomUUID().slice(0, 12);

let all = []; // { id, chat, way: 'out'|'in', name, size, done, state: 'ask'|'link'|'go'|'done'|'failed'|'refused', url, from }
const subs = new Set();
const draw = (next) => { all = next; subs.forEach((f) => f()); };
export const useTransfers = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => all);
const patch = (id, change) => draw(all.map((t) => (t.id === id ? { ...t, ...change } : t)));
const jobs = new Map(); // id -> { room, mesh, file, stop }

function end(id, state, extra = {}) {
  const job = jobs.get(id);
  jobs.delete(id);
  if (job) { clearTimeout(job.patience); setTimeout(() => { job.mesh?.close(); job.room.close(); }, 400); }
  patch(id, { state, ...extra });
}
/** Put a finished or refused line away; a running one stops on both sides. */
export function clearTransfer(id) {
  const t = all.find((x) => x.id === id);
  if (jobs.has(id)) { jobs.get(id).room.send('file', { k: 'stop', id }); end(id, 'failed'); }
  if (t?.url) setTimeout(() => URL.revokeObjectURL(t.url), 60000);
  draw(all.filter((x) => x.id !== id));
}

const cleanName = (name) => String(name || 'file').replace(/[\\/\u0000-\u001f\u202a-\u202e]/g, '_').slice(0, 120);

/** Offer a file to whoever is in the chat now. */
export function offerFile(chat, me, file) {
  if (file.size > MAX_DIRECT) throw new Error('bad_media');
  const id = crypto.randomUUID();
  const room = openRoom(chat, me);
  const job = { room, file };
  jobs.set(id, job);
  draw([...all, { id, chat, way: 'out', name: cleanName(file.name), size: file.size, done: 0, state: 'ask' }]);
  job.patience = setTimeout(() => { room.send('file', { k: 'stop', id }); end(id, 'failed', { why: 'no_answer' }); }, 120000);
  room.on('file', (d) => {
    if (d.id !== id) return;
    if (d.k === 'yes' && !job.mesh && d.from) {
      clearTimeout(job.patience);
      job.patience = setTimeout(() => end(id, 'failed', { why: 'no_link' }), 40000);
      patch(id, { state: 'link' });
      job.mesh = openMesh({ room, id: DEVICE, tag: `file:${id}`, onMessage: (_, m) => { if (m?.got === file.size) end(id, 'done', { done: file.size }); },
        onLine: (peer, up) => { if (up) { clearTimeout(job.patience); pump(id, job, peer).catch(() => end(id, 'failed', { why: 'lost' })); } else if (jobs.has(id)) end(id, 'failed', { why: 'lost' }); } });
      job.mesh.connect(d.from);
    } else if (d.k === 'no' && !job.mesh) end(id, 'refused');
    else if (d.k === 'stop') end(id, 'failed', { why: 'stopped' });
  });
  room.whenUp().then(() => room.send('file', { k: 'offer', id, name: cleanName(file.name), size: file.size, from: DEVICE }), () => end(id, 'failed', { why: 'lost' }));
}
async function pump(id, job, peer) {
  const dc = job.mesh.line(peer);
  dc.bufferedAmountLowThreshold = FULL / 2;
  patch(id, { state: 'go' });
  let shown = 0;
  for (let at = 0; at < job.file.size; at += PIECE * 16) {
    const block = await job.file.slice(at, at + PIECE * 16).arrayBuffer();
    for (let i = 0; i < block.byteLength; i += PIECE) {
      if (!jobs.has(id)) return;
      if (dc.readyState !== 'open') throw new Error('lost');
      if (dc.bufferedAmount > FULL) {
        await new Promise((resolve) => { const f = () => { dc.removeEventListener('bufferedamountlow', f); dc.removeEventListener('close', f); resolve(); }; dc.addEventListener('bufferedamountlow', f); dc.addEventListener('close', f); });
        if (dc.readyState !== 'open') throw new Error('lost');
      }
      dc.send(block.slice(i, i + PIECE));
    }
    if (Date.now() - shown > 200) { shown = Date.now(); patch(id, { done: Math.max(0, Math.min(job.file.size, at + block.byteLength - dc.bufferedAmount)) }); }
  }
}

/** While a chat is open: hear what the other side wants to send. Returns the undo. */
export function listenFiles(room, chat) {
  room.on('file', (d) => {
    if (d.k === 'offer' && d.id && d.from && d.from !== DEVICE && !all.some((t) => t.id === d.id) && d.size > 0 && d.size <= MAX_DIRECT) {
      draw([...all, { id: String(d.id), chat, way: 'in', name: cleanName(d.name), size: Number(d.size), done: 0, state: 'ask', from: String(d.from) }]);
    }
    if (d.k === 'stop' && all.some((t) => t.id === d.id && t.way === 'in' && t.state === 'ask')) draw(all.filter((t) => t.id !== d.id));
  });
}
export function refuseFile(chat, me, id) {
  const room = openRoom(chat, me);
  room.whenUp().then(() => room.send('file', { k: 'no', id }), () => {}).finally(() => room.close());
  draw(all.filter((t) => t.id !== id));
}
export function takeFile(chat, me, id) {
  const t = all.find((x) => x.id === id);
  if (!t || jobs.has(id)) return;
  const room = openRoom(chat, me);
  const job = { room };
  jobs.set(id, job);
  let got = 0; let loose = []; const blocks = []; let shown = 0;
  patch(id, { state: 'link' });
  job.patience = setTimeout(() => end(id, 'failed', { why: 'no_link' }), 45000);
  room.on('file', (d) => { if (d.id === id && d.k === 'stop') end(id, 'failed', { why: 'stopped' }); });
  job.mesh = openMesh({ room, id: DEVICE, tag: `file:${id}`,
    onLine: (_, up) => { if (up) { clearTimeout(job.patience); patch(id, { state: 'go' }); } else if (jobs.has(id)) end(id, 'failed', { why: 'lost' }); },
    onMessage: (from, data) => {
      if (from !== t.from || !(data instanceof ArrayBuffer) || !jobs.has(id)) return;
      got += data.byteLength;
      if (got > t.size) { end(id, 'failed', { why: 'lost' }); return; }
      loose.push(data);
      if (loose.length >= BLOCK) { blocks.push(new Blob(loose)); loose = []; }
      if (got === t.size) {
        // Never opened as a page: only ever saved.
        const url = URL.createObjectURL(new Blob([...blocks, ...loose], { type: 'application/octet-stream' }));
        job.mesh.send({ got }, from);
        end(id, 'done', { done: got, url });
      } else if (Date.now() - shown > 200) { shown = Date.now(); patch(id, { done: got }); }
    } });
  job.mesh.connect(t.from);
  room.whenUp().then(() => room.send('file', { k: 'yes', id, from: DEVICE }), () => end(id, 'failed', { why: 'lost' }));
}
export function saveFile(t) {
  const a = Object.assign(document.createElement('a'), { href: t.url, download: t.name });
  a.click();
}
