/** Draws the channel photo and the announcement pictures into brand/. */
import { mkdir } from 'node:fs/promises';
import { announcementHtml, avatarHtml } from './card.html.mjs';
import { dataUrl, openCamera } from './browser.mjs';

const root = new URL('../../', import.meta.url);
const out = new URL('brand/', root).pathname;
const PICTURES = {
  update: ['New update', 'My Zord just got better'],
  news: ['Announcement', 'From the My Zord team'],
  problem: ['Known issue', 'We are working on it', 'gold'],
  fixed: ['Fixed', 'Everything works again', 'fixed'],
};

await mkdir(out, { recursive: true });
const logo = await dataUrl(new URL('icon-512-v3.png', root), 'image/png');
const camera = await openCamera();
for (const [kind, [label, line, tone]] of Object.entries(PICTURES)) {
  await camera.shoot(announcementHtml({ label, line, logo, tone }), `${out}whatsapp-${kind}.jpg`, { height: 1080 });
}
await camera.shoot(avatarHtml({ logo }), `${out}whatsapp-channel.png`, { width: 1024, height: 1024, type: 'png' });
await camera.close();
