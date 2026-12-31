/**
 * One back press closes one thing.
 *
 * Every window, sheet or panel over a page registers here while it is open
 * (hooks/useBackClose.js) and
 * gets its own browser history entry, so the phone's back button, the back
 * gesture and the browser's arrow close the top one instead of leaving the
 * page. The router never hears about these entries: this module listens to
 * `popstate` first and passes on only real page changes.
 *
 * A layer entry is a copy of its page's state plus `zordLayer: { depth }`.
 * `moved` on it: the page's address changed while the window was open (a filter
 *   was applied), so the page entry below must take that address too.
 * `passed` on it: another page was opened from inside the window, so stepping
 *   over it must continue in the same direction.
 */
const WAIT_POP_MS = 700;
const SETTLE_MS = 600;

const strip = (state) => { const { zordLayer: _layer, ...rest } = state || {}; return rest; };

export function createBackStack(win) {
  const { history } = win;
  const nativePush = history.pushState.bind(history);
  const nativeReplace = history.replaceState.bind(history);
  const read = () => ({ idx: history.state?.idx ?? 0, depth: history.state?.zordLayer?.depth || 0 });

  let layers = []; // { close, live } — not live: its entry is already gone
  let prev = read();
  let pending = false;
  let pendingTimer = null;
  let settleTimer = null;
  let queue = [];
  let scheduled = false;
  let carry = null; // address this page's own entry should take once the window closes
  let owed = null; // the same, for a page being returned to

  const live = () => layers.filter((layer) => layer.live);
  const here = () => win.location.href;

  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; sync(); });
  };

  const settled = () => {
    pending = false;
    clearTimeout(pendingTimer);
    const jobs = queue;
    queue = [];
    jobs.forEach((job) => job());
    schedule();
  };

  const travel = (delta) => {
    pending = true;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(settled, WAIT_POP_MS);
    history.go(delta);
  };

  /** Their entries are gone. Whatever is still open a moment later gets a new one. */
  const expire = (list) => {
    if (!list.length) return;
    list.forEach((layer) => { layer.live = false; });
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => { layers.forEach((layer) => { layer.live = true; }); schedule(); }, SETTLE_MS);
  };

  /** Make the number of layer entries match the number of open windows. */
  function sync() {
    if (pending) return;
    const want = live().length;
    const { depth } = read();
    if (want < depth) { travel(want - depth); return; }
    for (let d = depth + 1; d <= want; d += 1) nativePush({ ...history.state, zordLayer: { depth: d } }, '', here());
    prev = read();
  }

  history.pushState = (state, title, url) => {
    const layer = history.state?.zordLayer;
    if (layer) nativeReplace({ ...history.state, zordLayer: { ...layer, passed: true } }, '');
    carry = null;
    nativePush(state, title, url);
    prev = read();
    expire(live());
  };

  history.replaceState = (state, title, url) => {
    const layer = history.state?.zordLayer;
    if (!layer) { nativeReplace(state, title, url); prev = read(); return; }
    nativeReplace({ ...strip(state), zordLayer: { ...layer, moved: true } }, title, url);
    carry = { state: strip(state), url: here() };
  };

  const onPop = (event) => {
    const now = read();
    const layer = history.state?.zordLayer;
    const quiet = () => event.stopImmediatePropagation();

    if (now.idx === prev.idx && now.depth < prev.depth) {
      // Down one or more windows on the same page.
      quiet();
      if (carry) {
        nativeReplace(layer ? { ...carry.state, zordLayer: { ...layer, moved: true } } : carry.state, '', carry.url);
        if (!layer) carry = null;
      }
      prev = now;
      const gone = live().slice(now.depth);
      expire(gone);
      gone.reverse().forEach((item) => { try { item.close(); } catch (error) { console.error('[backStack]', error); } });
      settled();
      return;
    }
    if (now.depth > 0) {
      // An entry whose window closed long ago: never stop on it.
      quiet();
      if (now.idx === prev.idx) {
        if (now.depth === prev.depth) settled();
        else travel(layer.passed ? 1 : prev.depth - now.depth);
        return;
      }
      if (layer.moved) owed = { state: strip(history.state), url: here() };
      travel(-now.depth);
      return;
    }
    if (owed) nativeReplace(owed.state, '', owed.url);
    owed = null;
    carry = null;
    prev = now;
    expire(live());
    settled(); // the router, listening after us, now draws the page
  };
  win.addEventListener('popstate', onPop, true);

  // A reload while a window was open leaves the browser on its entry.
  if (prev.depth) {
    if (history.state.zordLayer.moved) carry = { state: strip(history.state), url: here() };
    schedule();
  }

  /** Run now, or right after the entry being removed is really gone. */
  const whenIdle = (job) => { if (pending) queue.push(job); else job(); };

  return {
    add(close) {
      const layer = { close, live: true };
      layers.push(layer);
      schedule();
      return () => { layers = layers.filter((item) => item !== layer); schedule(); };
    },
    whenIdle,
    /** Page-level back (an arrow on the page): steps over open windows. */
    go(delta, atStart) {
      whenIdle(() => {
        const { idx, depth } = read();
        if (delta < 0 && idx + delta < 0) { atStart(); return; }
        const steps = delta < 0 ? delta - depth : delta;
        if (!steps) return;
        expire(live());
        travel(steps);
      });
    },
  };
}

let stack = null;
/** Must run before the router is created, so its listener comes after ours. */
export function backStack() {
  if (!stack && typeof window !== 'undefined') stack = createBackStack(window);
  return stack;
}

/** Where "back" leads on a page that was opened directly from a link. */
export function parentOf(pathname) {
  const work = /^\/discover\/(anime|manga)\//.exec(pathname);
  if (work) return `/${work[1]}`;
  if (pathname.startsWith('/discover/')) return '/discover';
  if (/^\/movies\/./.test(pathname)) return '/movies';
  if (/^\/news\/./.test(pathname)) return '/news';
  if (/^\/character\/./.test(pathname)) return '/characters';
  if (/^\/seasons\/./.test(pathname)) return '/seasons';
  if (/^\/chat\/./.test(pathname)) return '/chat';
  return '/';
}
