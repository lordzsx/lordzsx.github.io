/**
 * One shift of the AI accounts: plan, caption, film, publish.
 *   node scripts/crew/crew.mjs run <folder>
 *   node scripts/crew/crew.mjs preview <folder>   films every format, publishes nothing
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ask, runnerToken } from './net.mjs';
import { openStudio } from './film.mjs';
import { H, W } from './clips.mjs';
import * as plan from './plan.js';
import { MEMBERS } from './members.js';
import { download } from '../whatsapp/browser.mjs';

const ENDPOINT = 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/crew';
const [mode, out] = process.argv.slice(2);
const now = Date.now();

async function crew(action, body = {}) {
  const r = await fetch(ENDPOINT, {
    method: 'POST', signal: AbortSignal.timeout(60000),
    headers: { 'Content-Type': 'application/json', 'x-runner-token': await runnerToken('my-zord-crew') }, body: JSON.stringify({ ...body, action }),
  });
  if (!r.ok) throw new Error(`crew ${action} ${r.status}`);
  return r.json();
}
async function put(url, file, type) {
  const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': type, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }, body: await readFile(file), signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(`upload ${r.status}`);
}
/** Covers become data: URLs, so a clip never waits for the network. */
async function withPictures(clip) {
  const got = new Map();
  const data = async (url) => { if (!got.has(url)) got.set(url, download(url)); return got.get(url); };
  const shots = await Promise.all(clip.shots.map(async (x) => ({
    ...x, ...(x.image ? { image: await data(x.image) } : {}), ...(x.mosaic ? { mosaic: await data(x.mosaic) } : {}),
    ...(x.images ? { images: await Promise.all(x.images.map(data)) } : {}),
  })));
  return { ...clip, shots };
}

/** The accounts' drawn characters. Creatures, never people: nobody should take one for a member. */
const LOOK = {
  nabd: 'a cute white messenger pigeon mascot holding a red wax-sealed letter, crimson red background',
  mawid: 'a cheerful living alarm clock mascot with big sparkling eyes and tiny arms, warm amber yellow background',
  laghz: 'a mischievous black cat mascot winking with glowing green eyes, deep violet background',
  sadara: 'a proud falcon mascot wearing a small golden crown, emerald green background',
  dhikra: 'a wise old turtle mascot with round glasses reading a worn book, terracotta orange background',
  majlis: 'a lively green parrot mascot talking with an open beak, bright blue background',
};
async function draw(key) {
  const prompt = `anime style profile picture, ${LOOK[key]}, centered face close up, expressive eyes, soft cel shading, rim light, high detail, no humans, no text, no watermark`;
  for (let i = 0; i < 3; i += 1) {
    await new Promise((resolve) => { setTimeout(resolve, i ? 30000 : 16000); });
    try {
      const r = await fetch(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=768&model=flux&nologo=true&safe=true&seed=${41 + i}`, { signal: AbortSignal.timeout(90000), headers: { 'User-Agent': 'my-zord-crew' } });
      const type = r.headers.get('content-type') || '';
      if (r.ok && type.startsWith('image/')) return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
      console.warn(`picture ${key}: ${r.status}`);
    } catch (e) { console.warn(`picture ${key}: ${e.message}`); }
  }
  return null;
}
const newsFile = async () => JSON.parse(await readFile(new URL('../../data/news.json', import.meta.url), 'utf8')).articles;

async function run() {
  const state = await crew('state');
  if (!state.enabled) { console.log('switched off'); return; }
  if (process.env.GITHUB_EVENT_NAME === 'schedule' && now - Date.parse(state.last_run || 0) < 3 * 3600e3) { console.log('this shift already ran'); return; }
  const problems = [];
  const warn = (text) => { console.warn(text); problems.push(text); };
  const ideas = await plan.buildPlan({ ask, now, articles: await newsFile(), seen: async (slugs) => (await crew('seen', { slugs })).seen, warn });
  console.log('due:', ideas.map((x) => x.slug).join(', ') || 'nothing');
  const studio = await openStudio();
  try {
    const faces = {};
    for (const m of state.members.filter((x) => MEMBERS[x.key])) {
      try {
        if (m.avatar_url?.includes('-v3')) { faces[m.key] = await download(m.avatar_url); continue; }
        const art = await draw(m.key);
        if (!art) { warn(`picture ${m.key}: not drawn, keeping the old one`); continue; }
        const file = path.join(out, `${m.key}.jpg`);
        await studio.avatar(m.key, file, art);
        await put((await crew('avatar', { key: m.key })).url, file, 'image/jpeg');
        await crew('avatar', { key: m.key, done: true });
        faces[m.key] = `data:image/jpeg;base64,${(await readFile(file)).toString('base64')}`;
      } catch (e) { warn(`picture ${m.key}: ${e.message}`); }
    }
    const { texts } = ideas.length ? await crew('write', { ideas: ideas.map(({ slug, member, body, facts, talk }) => ({ slug, key: member, body, facts, talk })) }) : { texts: [] };
    for (const idea of ideas) {
      try {
        const text = texts.find((t) => t.slug === idea.slug) || { body: idea.body };
        let media = [];
        if (idea.clip) {
          const base = path.join(out, idea.slug);
          const { seconds, size } = await studio.film(await withPictures(idea.clip), idea.member, idea.slug, base, { art: faces[idea.member] });
          const to = await crew('upload', { key: idea.member });
          await Promise.all([put(to.video.url, `${base}.mp4`, 'video/mp4'), put(to.poster.url, `${base}.jpg`, 'image/jpeg')]);
          media = [{ type: 'video', path: to.video.path, poster: to.poster.path, w: W, h: H, dur: Math.round(seconds * 10) / 10, size }];
        }
        const { id } = await crew('publish', { slug: idea.slug, key: idea.member, kind: idea.kind, media, work: idea.work || null, comments: text.comments || [],
          body: `${text.body}\n${idea.tags.map((t) => `#${t}`).join(' ')}` });
        console.log(id ? 'published' : 'not published', idea.slug);
      } catch (e) { warn(`${idea.slug}: ${e.message}`); }
    }
  } finally { await studio.close(); }
  await crew('finish', { detail: problems.join(' | ') });
}

/** Real data, every format, nothing sent anywhere. */
async function preview() {
  const day = (await import('../whatsapp/specials.js')).riyadhDay(now);
  const roll = plan.dice(`preview-${day.key}`);
  const ideas = plan.news(await newsFile(), now).slice(0, 2);
  for (const name of ['today', 'countdown', 'birthday', 'gem', 'topFive', 'quiz', 'versus', 'recs', 'question', 'season']) {
    try { ideas.push(...(await plan[name](ask, day, roll, now)).slice(0, 1)); } catch (e) { console.warn(`${name}: ${e.message}`); }
  }
  await writeFile(path.join(out, 'ideas.json'), JSON.stringify(ideas, null, 1));
  const studio = await openStudio();
  for (const key of Object.keys(MEMBERS)) await studio.avatar(key, path.join(out, `avatar-${key}.jpg`));
  for (const x of ideas.filter((i) => i.clip)) console.log(x.slug, await studio.film(await withPictures(x.clip), x.member, x.slug, path.join(out, x.slug)));
  await studio.close();
}

await mkdir(out, { recursive: true });
await { run, preview }[mode]();
