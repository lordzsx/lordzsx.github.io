import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackStack, parentOf } from './backStack.js';

/** A browser window reduced to its session history; go() is asynchronous as in browsers. */
function fakeWindow(url = '/', state = { idx: 0 }) {
  const entries = [{ state, url }];
  let at = 0;
  const listeners = [];
  const win = {
    entries,
    get at() { return at; },
    location: { get href() { return entries[at].url; } },
    addEventListener: (type, fn, capture) => { if (capture) listeners.unshift(fn); else listeners.push(fn); },
    history: {
      get state() { return entries[at].state; },
      pushState(next, _title, to) { entries.splice(at + 1); entries.push({ state: next, url: to ?? entries[at].url }); at += 1; },
      replaceState(next, _title, to) { entries[at] = { state: next, url: to ?? entries[at].url }; },
      go(delta) {
        setTimeout(() => {
          if (!delta || !entries[at + delta]) return;
          at += delta;
          let stopped = false;
          for (const fn of listeners) { fn({ stopImmediatePropagation: () => { stopped = true; } }); if (stopped) break; }
        }, 1);
      },
    },
  };
  return win;
}
const rest = (ms = 25) => new Promise((done) => { setTimeout(done, ms); });

function setup(url, state) {
  const win = fakeWindow(url, state);
  const back = createBackStack(win);
  const pages = [];
  win.addEventListener('popstate', () => pages.push(win.location.href));
  const open = (to, idx) => back.whenIdle(() => win.history.pushState({ idx }, '', to));
  /** A window that really closes when asked, like a React sheet. */
  const sheet = () => {
    const item = { closed: 0 };
    item.remove = back.add(() => { item.closed += 1; queueMicrotask(item.remove); });
    return item;
  };
  const press = async () => { win.history.go(-1); await rest(); };
  return { win, back, pages, open, sheet, press };
}

test('back closes the open window and stays on the page', async () => {
  const { win, pages, open, sheet, press } = setup();
  open('/a', 1);
  const one = sheet(); await rest();
  await press();
  assert.equal(one.closed, 1);
  assert.equal(win.location.href, '/a');
  assert.deepEqual(pages, []);
  await press();
  assert.deepEqual(pages, ['/']);
});

test('stacked windows close one per press, top first', async () => {
  const { win, open, sheet, press } = setup();
  open('/a', 1);
  const low = sheet(); await rest();
  const top = sheet(); await rest();
  await press();
  assert.deepEqual([low.closed, top.closed], [0, 1]);
  await press();
  assert.equal(low.closed, 1);
  assert.equal(win.location.href, '/a');
});

test('closing by button leaves no dead back press', async () => {
  const { pages, open, sheet, press } = setup();
  open('/a', 1);
  sheet().remove(); await rest();
  const item = sheet(); await rest();
  item.remove(); await rest();
  await press();
  assert.deepEqual(pages, ['/']);
});

test('swapping one window for another keeps a single entry', async () => {
  const { win, sheet, press } = setup();
  const one = sheet(); await rest();
  one.remove();
  const two = sheet(); await rest();
  assert.equal(win.entries.length, 2);
  await press();
  assert.equal(two.closed, 1);
});

test('a page opened from a window: one press returns to the page under it', async () => {
  const { win, pages, open, sheet, press } = setup();
  open('/a', 1);
  const low = sheet(); await rest();
  const top = sheet(); await rest();
  open('/b', 2);
  low.remove(); top.remove(); await rest();
  await press();
  assert.equal(win.location.href, '/a');
  assert.equal(win.history.state.zordLayer, undefined);
  assert.deepEqual(pages, ['/a']);
});

test('a page opened right after closing a window is not lost', async () => {
  const { win, open, sheet, press } = setup();
  const item = sheet(); await rest();
  item.remove();
  await Promise.resolve(); await Promise.resolve();
  open('/b', 1); await rest();
  assert.equal(win.location.href, '/b');
  await press();
  assert.equal(win.location.href, '/');
  assert.equal(win.history.state.zordLayer, undefined);
});

test('a filter applied inside a window survives closing it, and leaving through it', async () => {
  const { win, pages, open, sheet, press } = setup();
  open('/list', 1);
  const item = sheet(); await rest();
  win.history.replaceState({ idx: 1 }, '', '/list?g=1');
  item.remove(); await rest();
  assert.equal(win.location.href, '/list?g=1');
  assert.equal(win.history.state.zordLayer, undefined);
  const again = sheet(); await rest();
  win.history.replaceState({ idx: 1 }, '', '/list?g=2');
  open('/b', 2); again.remove(); await rest();
  await press();
  assert.deepEqual(pages, ['/list?g=2']);
});

test('the arrow on a page goes back a page even with a window open', async () => {
  const { back, pages, open, sheet } = setup();
  open('/a', 1);
  const item = sheet(); await rest();
  item.remove();
  back.go(-1, () => assert.fail('there is a page to return to'));
  await rest();
  assert.deepEqual(pages, ['/']);
});

test('the arrow on a directly opened page uses the fallback', () => {
  const { back } = setup('/news/x');
  let used = false;
  back.go(-1, () => { used = true; });
  assert.ok(used);
});

test('a window that refuses to close is guarded again', async () => {
  const { back, win } = setup();
  let asked = 0;
  back.add(() => { asked += 1; }); await rest();
  win.history.go(-1); await rest(700);
  assert.equal(win.history.state.zordLayer.depth, 1);
  win.history.go(-1); await rest();
  assert.equal(asked, 2);
});

test('a reload with a window open does not leave a dead press', async () => {
  const win = fakeWindow('/a', { idx: 1 });
  win.history.pushState({ idx: 1, zordLayer: { depth: 1 } }, '');
  createBackStack(win); await rest();
  assert.equal(win.history.state.zordLayer, undefined);
});

test('forward never stops on a closed window', async () => {
  const { win, open, sheet, press } = setup();
  const item = sheet(); await rest();
  open('/b', 1); item.remove(); await rest();
  await press();
  win.history.go(1); await rest();
  assert.equal(win.location.href, '/b');
  await press();
  assert.equal(win.location.href, '/');
});

test('every directly opened page has a section to return to', () => {
  assert.equal(parentOf('/discover/manga/12'), '/manga');
  assert.equal(parentOf('/discover/anime/al/9'), '/anime');
  assert.equal(parentOf('/discover/section/top'), '/discover');
  assert.equal(parentOf('/movies/4'), '/movies');
  assert.equal(parentOf('/news/k'), '/news');
  assert.equal(parentOf('/settings'), '/');
});
