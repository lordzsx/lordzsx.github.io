/** Turns a clip into an MP4 and a poster: Chrome draws each frame, ffmpeg joins them. */
import { spawn } from 'node:child_process';
import { stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { H, W, avatarHtml, clipHtml } from './clips.mjs';
import { compose } from './music.mjs';

const require = createRequire(import.meta.url);
const FPS = 30;

export async function openStudio() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const load = async (html) => { await page.setContent(html, { waitUntil: 'load', timeout: 30000 }); await page.evaluate(() => window.ready); };
  return {
    /** Writes <base>.mp4 and <base>.jpg; `stills` also keeps single moments (seconds). */
    async film(clip, member, seed, base, { stills = [], art = null } = {}) {
      const { html, seconds, mood, cuts } = clipHtml(clip, member, seed, art);
      await page.setViewportSize({ width: W, height: H });
      await load(html);
      const shoot = async (t, quality = 92) => { await page.evaluate((ms) => window.seek(ms), t * 1000); return page.screenshot({ type: 'jpeg', quality }); };
      for (const t of stills) await writeFile(`${base}-${t}.jpg`, await shoot(t));
      if (stills.length) return { seconds };
      await writeFile(`${base}.wav`, compose(mood, seconds, cuts, seed));
      const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-i', `${base}.wav`,
        '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', '25', '-maxrate', '1400k', '-bufsize', '2800k',
        '-vf', 'scale=in_range=full:out_range=tv', '-c:a', 'aac', '-b:a', '80k', '-shortest', '-movflags', '+faststart', `${base}.mp4`];
      const ffmpeg = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
      const done = new Promise((resolve, reject) => { ffmpeg.on('error', reject); ffmpeg.on('close', (code) => (code ? reject(new Error(`ffmpeg ${code}`)) : resolve())); });
      done.catch(() => {}); // awaited below
      const frames = Math.floor(seconds * FPS);
      for (let i = 0; i < frames; i += 1) {
        if (ffmpeg.exitCode !== null) break;
        if (!ffmpeg.stdin.write(await shoot(i / FPS))) await Promise.race([new Promise((r) => { ffmpeg.stdin.once('drain', r); }), done]);
      }
      ffmpeg.stdin.end();
      await done;
      await writeFile(`${base}.jpg`, await shoot(Math.min(4.2, seconds / 2), 78));
      return { seconds, size: (await stat(`${base}.mp4`)).size };
    },
    async avatar(member, file, art) {
      await page.setViewportSize({ width: 400, height: 400 });
      await load(avatarHtml(member, art));
      await writeFile(file, await page.screenshot({ type: 'jpeg', quality: 90 }));
    },
    close: () => browser.close(),
  };
}
