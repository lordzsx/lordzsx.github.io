// How the app was opened, as found by the launch screen (src/boot/boot.js).
export const bootScreen = /** @type {any} */ (globalThis).__zboot || null;

/** The app was closed for good before this opening. */
export const isColdBoot = !!bootScreen?.cold;
/** ...and opened at its own address, so the full refresh runs behind the logo. */
export const isFullBoot = !!bootScreen?.full;
/** Anything stored before this moment is asked for again; 0 when the app was only left. */
export const openedAt = isColdBoot ? bootScreen.at : 0;
