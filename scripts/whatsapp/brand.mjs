/** Draws the channel photo and the announcement pictures into brand/. */
import { mkdir } from 'node:fs/promises';
import { announcementHtml, avatarHtml } from './card.html.mjs';
import { dataUrl, openCamera } from './browser.mjs';

const root = new URL('../../', import.meta.url);
const out = new URL('brand/', root).pathname;
const PICTURES = {
  update: ['تحديث جديد', 'My Zord صار أفضل'],
  news: ['خبر من My Zord', 'التفاصيل في الأسفل'],
  problem: ['تنبيه', 'فريق My Zord يتابع المشكلة', '#c26a00, #ffb300 55%, #ffd45c', '#1a0f00'],
  fixed: ['تم الإصلاح', 'كل شيء عاد للعمل', '#06612f, #0fa552 55%, #35c974'],
};

await mkdir(out, { recursive: true });
const logo = await dataUrl(new URL('icon-512-v3.png', root), 'image/png');
const camera = await openCamera();
for (const [kind, [label, line, colors, ink]] of Object.entries(PICTURES)) {
  await camera.shoot(announcementHtml({ label, line, logo, colors, ink }), `${out}whatsapp-${kind}.jpg`, { height: 1080 });
}
await camera.shoot(avatarHtml({ logo }), `${out}whatsapp-channel.png`, { width: 1024, height: 1024, type: 'png' });
await camera.close();
