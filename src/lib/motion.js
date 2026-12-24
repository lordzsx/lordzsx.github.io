/**
 * One motion language for the whole app.
 * Nothing else should hand-roll durations/easings — import from here.
 */

export const DUR = { fast: 0.12, base: 0.2, slow: 0.32 };
export const EASE = [0.22, 1, 0.36, 1];

/** Cards and buttons press down to 0.97. */
export const TAP = { scale: 0.97 };
export const tapProps = { whileTap: TAP, transition: { duration: DUR.fast, ease: EASE } };

/** Page change: fade + 8px slide, 200ms. */
export const pageMotion = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: DUR.base, ease: EASE },
};

export const fadeIn = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: DUR.base, ease: EASE },
};

/** Stagger step and the total budget for one screen of items. */
export const STAGGER = 0.03;
export const STAGGER_MAX = 0.3;
const FIRST_SCREEN = 12;

/**
 * Entrance for one item of a grid/row.
 * The first screen staggers 30ms apart (capped at 300ms); anything loaded
 * later only fades in, so scrolling never feels like it is re-animating.
 */
export function staggerChild(index = 0) {
  if (index >= FIRST_SCREEN) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      transition: { duration: DUR.fast, ease: EASE },
    };
  }
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: DUR.base,
      ease: EASE,
      delay: Math.min(index * STAGGER, STAGGER_MAX),
    },
  };
}

/** Sliding active indicator shared by every tab / segmented control. */
export const indicatorTransition = { type: 'spring', stiffness: 420, damping: 36 };

/** Bottom sheets and popups. Critically damped, so the page never shows under a bouncing edge. */
export const sheetTransition = { type: 'spring', stiffness: 340, damping: 37, mass: 1 };
