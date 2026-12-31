import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Router } from 'react-router-dom';
import { createBrowserHistory } from '@remix-run/router';
import { isEco } from '@/lib/ecoMode';
import { isWorkPage, motionFor, pageFamily } from '@/lib/pageMotion';
import { setTurn } from '@/lib/turnState';
import { backStack, parentOf } from '@/lib/backStack';

const root = document.documentElement;
const COVER = 'work-cover';

/** Page turns need the browser's own snapshots; anything else gets the short CSS entrance. */
export function pageTurnsOn() {
  return typeof document.startViewTransition === 'function'
    && !isEco()
    && !root.classList.contains('reduce-motion')
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const onScreen = (el) => {
  const box = el?.getBoundingClientRect();
  return !!box && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight
    && box.right > 0 && box.left < window.innerWidth;
};

// The cover under the last press, so it can travel into the page it opens.
let pressed = null;
document.addEventListener('click', (event) => {
  const card = event.target?.closest?.('.vol-card, .slip, [data-cover-source]');
  const cover = card?.matches('.vol, [data-cover-source]') ? card : card?.querySelector('.vol, .vol-mini');
  pressed = cover ? { cover, at: performance.now() } : null;
}, true);

// Where each opened work was left: page position and which cover it came from.
const origins = new Map();

/** The same cover, at the same place it was pressed (one work can stand in several rows). */
function originCover({ src, x, top }) {
  const same = [...document.querySelectorAll('.vol, .vol-mini, [data-cover-source]')]
    .filter((el) => src && el.querySelector('img')?.src === src && onScreen(el));
  const distance = (el) => { const box = el.getBoundingClientRect(); return Math.abs(box.left - x) + Math.abs(box.top - top); };
  return same.sort((a, b) => distance(a) - distance(b))[0];
}

/** The opened page may need a moment to place its cover; the old page stays up meanwhile. */
async function coverOfPage() {
  const until = performance.now() + 140;
  let cover = document.querySelector('[data-work-cover]');
  while (!onScreen(cover) && performance.now() < until) {
    await new Promise((done) => { setTimeout(done, 16); });
    cover = document.querySelector('[data-work-cover]');
  }
  return cover;
}

function turn(kind, from, to, commit) {
  const named = [];
  const name = (el) => { if (!onScreen(el)) return; el.style.viewTransitionName = COVER; named.push(el); };
  const release = () => { named.splice(0).forEach((el) => { el.style.viewTransitionName = ''; }); };

  const opensWork = kind === 'open' && isWorkPage(to);
  const leavesWork = kind === 'back' && isWorkPage(from);
  const source = opensWork && pressed && performance.now() - pressed.at < 1500 && pressed.cover.isConnected ? pressed.cover : null;
  if (source) {
    const box = source.getBoundingClientRect();
    origins.set(to, { page: from, y: window.scrollY, src: source.querySelector('img')?.src, x: box.left, top: box.top });
    name(source);
  } else if (leavesWork) {
    name(document.querySelector('[data-work-cover]'));
  }

  root.dataset.turn = kind;
  root.dataset.page = pageFamily(kind === 'back' ? from : to);
  const transition = document.startViewTransition(async () => {
    release();
    if (kind !== 'back') window.scrollTo(0, 0);
    flushSync(commit);
    if (source) name(await coverOfPage());
    else if (leavesWork) {
      const origin = origins.get(from);
      if (origin?.page !== to) return;
      window.scrollTo(0, origin.y);
      name(originCover(origin));
    }
  });
  setTurn(transition.finished);
  // A newer navigation may already own the attribute by the time this one ends.
  const token = String(performance.now());
  root.dataset.turnId = token;
  transition.finished.catch(() => {}).finally(() => {
    release();
    if (root.dataset.turnId !== token) return;
    delete root.dataset.turn;
    delete root.dataset.page;
    delete root.dataset.turnId;
  });
  transition.ready.catch(() => {});
}

/** Page changes wait for a closing window's entry; "back" from a directly opened page leads to its section. */
function withBackStack(history) {
  const back = backStack();
  return {
    createHref: history.createHref,
    encodeLocation: history.encodeLocation,
    push: (to, state) => back.whenIdle(() => history.push(to, state)),
    replace: (to, state) => back.whenIdle(() => history.replace(to, state)),
    go: (delta) => back.go(delta, () => history.replace(parentOf(history.location.pathname))),
  };
}

/** BrowserRouter whose page changes are drawn as a page being turned. */
export default function PageTurnRouter({ children }) {
  const historyRef = useRef(null);
  if (!historyRef.current) {
    backStack(); // first, so it hears back presses before the router does
    const created = createBrowserHistory({ window, v5Compat: true });
    historyRef.current = { history: created, navigator: withBackStack(created) };
  }
  const { history, navigator } = historyRef.current;
  const [state, setState] = useState({ action: history.action, location: history.location });
  const shown = useRef(history.location.pathname);

  useLayoutEffect(() => history.listen(({ action, location, delta }) => {
    const from = shown.current;
    const to = location.pathname;
    shown.current = to;
    const commit = () => setState({ action, location });
    const kind = pageTurnsOn() ? motionFor(from, to, action, delta) : null;
    if (kind) turn(kind, from, to, commit);
    else commit();
  }), [history]);

  return (
    <Router location={state.location} navigationType={state.action} navigator={navigator}>
      {children}
    </Router>
  );
}
