// One visit to WhatsApp: link the device if an admin asked for it, or send the
// posts whose turn has come, then disconnect. See supabase/functions/whatsapp.
import { say } from './quiet.mjs';
import { randomInt } from 'node:crypto';
import makeWASocket, { Browsers, DisconnectReason, fetchLatestWaWebVersion, generateMessageIDV2, isJidNewsletter } from 'baileys';
import { api } from './api.mjs';
import { openSession } from './session.mjs';

const LINK_MINUTES = 12;
const MAX_CODES = 4;
const ACK_TIMEOUT_MS = 60_000;
const silent = { level: 'silent', child: () => silent, trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {} };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const codeOf = (error) => error?.output?.statusCode || error?.code || 0;

const { version } = await fetchLatestWaWebVersion({}).catch(() => ({}));

/** Resolves with { sock } once connected, or { closed: code } if it ends first. */
function connect(session, onReady, timeoutMs = 60_000) {
  return new Promise((resolve) => {
    const sock = makeWASocket({
      auth: session.state,
      logger: silent,
      ...(version ? { version } : {}),
      browser: Browsers.ubuntu('Chrome'),
      // Stay out of the owner's private life: no history, no chats, and the
      // phone keeps its own notifications.
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      shouldIgnoreJid: (jid) => !isJidNewsletter(jid),
      qrTimeout: 60_000,
    });
    const timer = setTimeout(() => { sock.end(undefined); resolve({ closed: DisconnectReason.timedOut }); }, timeoutMs);
    const done = (result) => { clearTimeout(timer); resolve(result); };
    let asked = false;
    sock.ev.on('creds.update', (changes) => session.update(changes));
    sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (qr && !asked && onReady) {
        asked = true;
        try { await onReady(sock); } catch (e) { sock.end(undefined); done({ closed: codeOf(e) || 1, refused: true }); }
      }
      if (connection === 'open') done({ sock });
      if (connection === 'close') done({ closed: codeOf(lastDisconnect?.error) || DisconnectReason.connectionClosed });
    });
  });
}

async function link({ phone }) {
  say(`::add-mask::${phone}`);
  const deadline = Date.now() + LINK_MINUTES * 60_000;
  let session = openSession();
  let last = 0;
  for (let codes = 0, tries = 0; tries < 12 && Date.now() < deadline; tries += 1) {
    const paired = session.paired();
    if (!paired) {
      if (codes >= MAX_CODES) break;
      session = openSession();
    }
    const result = await connect(session, paired ? null : async (sock) => {
      const code = await sock.requestPairingCode(phone);
      codes += 1;
      say(`::add-mask::${code}`);
      await api('code', { code });
      say('code ready');
    }, paired ? 60_000 : Math.max(30_000, deadline - Date.now()));
    if (result.sock) {
      // Give WhatsApp a moment to finish registering the new device.
      await sleep(8000);
      await api('save', { session: session.serialize(), linked: true });
      say('linked');
      return { ...result, session };
    }
    last = result.closed;
    say(`closed ${last}`);
    if (result.refused) break;
    if (!session.paired()) await sleep(3000);
  }
  await api('finish', { outcome: 'link_failed', detail: `code_${last}` });
  return null;
}

/** Width and height, so the channel lays the picture out before it loads. */
function pictureSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return {};
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
  }
  return {};
}

/** Sends one post and waits for WhatsApp's own answer to it. */
async function post(sock, channel, item) {
  let image = null;
  let mimetype = 'image/jpeg';
  if (item.image_url) {
    try {
      const r = await fetch(item.image_url, { signal: AbortSignal.timeout(20_000) });
      const type = /^image\/(jpeg|png|webp)/.exec(r.headers.get('content-type') || '')?.[0];
      if (r.ok && type) { image = Buffer.from(await r.arrayBuffer()); mimetype = type; }
    } catch { /* goes out as text */ }
  }
  const messageId = generateMessageIDV2(sock.user?.id);
  const answer = new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ unknown: true }), ACK_TIMEOUT_MS);
    sock.ws.on('CB:ack,class:message', (node) => {
      if (node?.attrs?.id !== messageId) return;
      clearTimeout(timer);
      resolve(node.attrs.error ? { ok: false, error: `whatsapp_${node.attrs.error}` } : { ok: true });
    });
  });
  try {
    await sock.sendMessage(channel, image
      ? { image, caption: item.text, mimetype, ...pictureSize(image) }
      : { text: item.text, linkPreview: null }, { messageId });
  } catch (e) {
    return { ok: false, error: `send_${codeOf(e)}` };
  }
  return { ...(await answer), image: !!image };
}

async function deliver(sock, { channel, posts }) {
  // Only admins may ask this, so an answer proves the number can post.
  const isAdmin = await sock.newsletterAdminCount(channel).then(() => true, () => false);
  let failed = '';
  for (const [i, item] of posts.entries()) {
    if (i) await sleep(randomInt(15_000, 40_000));
    const result = await post(sock, channel, item);
    await api('sent', { id: item.id, ...result });
    say(`post ${i + 1}/${posts.length}: ${result.ok ? 'sent' : result.unknown ? 'unconfirmed' : result.error}${result.image ? ' with picture' : ''}`);
    if (!result.ok && !result.unknown) failed = result.error;
    else if (result.ok) failed = '';
  }
  return { role: isAdmin ? 'admin' : 'unknown', detail: failed };
}

async function main() {
  let job = await api('claim');
  say(`job: ${job.mode}`);
  if (job.mode === 'idle') return;

  let open;
  if (job.mode === 'link') {
    open = await link(job);
    if (!open) return;
    job = await api('claim', { force: true });
    if (job.mode !== 'send') return;
  } else {
    const session = openSession(job.session);
    for (let tries = 0; tries < 3 && !open?.sock; tries += 1) {
      if (tries) await sleep(5000 * tries);
      open = { ...(await connect(session)), session };
      if ([DisconnectReason.loggedOut, DisconnectReason.forbidden].includes(open.closed)) {
        await api('finish', { outcome: 'logged_out', detail: `code_${open.closed}` });
        say(`logged out ${open.closed}`);
        return;
      }
    }
    if (!open.sock) {
      await api('finish', { outcome: 'offline', detail: `code_${open.closed}` });
      say(`could not connect ${open.closed}`);
      return;
    }
  }
  const report = await deliver(open.sock, job);
  await sleep(3000);
  open.sock.end(undefined);
  await api('save', { session: open.session.serialize() });
  await api('finish', { outcome: 'done', ...report });
}

await main();
process.exit(0);
