/**
 * Opening the app.
 *
 * Closed for good, then opened: Home, behind the logo screen, while every
 * piece of data is asked for again. Only left and come back to: nothing here
 * runs, the page is still there. The difference is a mark in sessionStorage,
 * which lives exactly as long as the open app (see src/boot/boot.js, which
 * paints the screen before this file has arrived).
 */
import { createBootPlan, FULL_STEPS, QUICK_STEPS, FULL_MIN, FULL_MAX, QUICK_MAX } from './bootPlan';
import { getLang } from './i18n';
import { bootScreen as screen, isColdBoot, isFullBoot, openedAt } from './bootState';

const ALIVE = 'zord_alive';

export { isColdBoot, isFullBoot, openedAt };

const LABELS = {
  account: ['نفتح حسابك', 'Opening your account'],
  version: ['نتأكد من آخر إصدار', 'Checking for the latest version'],
  library: ['نحدّث مكتبتك', 'Updating your library'],
  featured: ['نجلب الأعمال الرائجة', 'Getting what is trending'],
  episodes: ['نجلب الحلقات الجديدة', 'Getting new episodes'],
  pages: ['نجهّز الصفحات', 'Preparing the pages'],
  update: ['نثبّت التحديث الجديد', 'Installing the new update'],
  ready: ['أهلاً بك', 'Welcome'],
};
const say = (name) => LABELS[name]?.[getLang() === 'en' ? 1 : 0];

const plan = createBootPlan(isFullBoot ? FULL_STEPS : QUICK_STEPS);
let over = !screen;
let held = false;
let waiting = [];

/** The covers the reader is about to see; the screen opens on pictures, not on grey. */
function firstPictures() {
  const shown = Array.from(document.querySelectorAll('#root img')).filter((img) => {
    if (img.complete) return false;
    const box = img.getBoundingClientRect();
    return box.width > 40 && box.top < window.innerHeight && box.bottom > 0 && box.left < window.innerWidth && box.right > 0;
  });
  return Promise.all(shown.map((img) => new Promise((done) => {
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  })));
}

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function finish() {
  if (over || held) return;
  over = true;
  if (isFullBoot) {
    screen.set(100, say('ready'));
    await Promise.all([
      pause(Math.max(420, FULL_MIN - (Date.now() - screen.at))),
      Promise.race([firstPictures(), pause(900)]),
    ]);
  }
  try { sessionStorage.setItem(ALIVE, '1'); } catch { /* storage blocked: every opening is a full one */ }
  // Leave on a frame of its own, so the leaves do not start in the middle of work.
  requestAnimationFrame(() => {
    screen.leave();
    const jobs = waiting;
    waiting = [];
    jobs.forEach((job) => job());
  });
}

function step(name) {
  if (over || held || !plan.done(name)) return;
  if (plan.finished) { finish(); return; }
  if (isFullBoot) screen.set(plan.percent, say(plan.next));
}

/** The launch screen waits for `promise`, whether it succeeds or not. */
export function trackBoot(name, promise) {
  if (!over && plan.has(name)) Promise.resolve(promise).then(() => step(name), () => step(name));
  return promise;
}

/** Steps this opening does not have. */
export const skipBoot = (...names) => { names.forEach(step); };

/** Show the page now: a visitor without an account, or nothing left to wait for. */
export const endBoot = () => { finish(); };

/** Run once the page can be seen; at once when it already can. */
export function afterBoot(job) {
  if (over && !waiting.length && !document.getElementById('zboot')?.matches('.on:not(.out)')) { job(); return () => {}; }
  waiting.push(job);
  return () => { waiting = waiting.filter((item) => item !== job); };
}

/** A newer version was found while opening: the screen stays until the page reloads itself. */
export function holdBootForUpdate() {
  if (over) return false;
  held = true;
  screen.set(100, say('update'));
  return true;
}

export const isBooting = () => !over;

if (screen) {
  if (isFullBoot) screen.set(plan.percent, say(plan.next));
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  // Without a network the saved copies are all there is.
  setTimeout(finish, isFullBoot ? (offline ? FULL_MIN : FULL_MAX) : QUICK_MAX);
}
