// What an opening of the app has to do before the page shows. Kept free of the
// DOM so it is testable; boot.js runs it.

/** The app opened after being closed for good, at its own address. */
export const FULL_STEPS = [
  { name: 'account', weight: 18 },
  { name: 'version', weight: 6 },
  { name: 'library', weight: 24 },
  { name: 'featured', weight: 20 },
  { name: 'episodes', weight: 18 },
  { name: 'pages', weight: 14 },
];
/** A link, an alert or a reload: the page asked for matters, not a full refresh. */
export const QUICK_STEPS = [{ name: 'account', weight: 100 }];

/** Never shorter than the logo needs to be seen, never longer than a person waits. */
export const FULL_MIN = 1200;
export const FULL_MAX = 6500;
export const QUICK_MAX = 5000;

export function createBootPlan(steps) {
  const left = new Map(steps.map((step) => [step.name, step.weight]));
  const total = steps.reduce((sum, step) => sum + step.weight, 0);
  return {
    /** True when this finished a step that was still open. */
    done(name) { return left.delete(name); },
    has: (name) => left.has(name),
    get next() { return left.keys().next().value || null; },
    get percent() {
      let rest = 0;
      left.forEach((weight) => { rest += weight; });
      return Math.round(100 - (rest / total) * 92);
    },
    get finished() { return left.size === 0; },
  };
}

/** Data written before the app was opened is shown at once but always asked for again. */
export const isStale = (writtenAt, ttl, openedAt, now = Date.now()) =>
  !writtenAt || writtenAt < openedAt || now - writtenAt >= ttl;
