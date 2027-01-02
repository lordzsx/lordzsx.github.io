/* In the installed app the page already owns the screen, so the player fills it with CSS.
   That avoids the browser's "swipe to exit full screen" notice, which a page cannot hide. */
export const isInstalled = () => window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement;

export function setAppFullscreen(stage, on) {
  stage.classList.toggle('zord-app-full', on);
  // A transformed or filtered parent would trap a fixed element inside itself.
  for (let el = stage.parentElement; el && el !== document.body; el = el.parentElement) el.classList.toggle('zord-app-full-parent', on);
}
