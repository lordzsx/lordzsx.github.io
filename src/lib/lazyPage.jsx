import { lazy, useState } from 'react';

/**
 * React.lazy() suspends for at least one frame even when the chunk is already
 * in memory, which flashed the loading screen on pages that were preloaded.
 * This renders a downloaded page synchronously and only suspends when its code
 * has really not arrived yet. `.preload()` downloads it ahead of the tap.
 */
export function lazyPage(load) {
  let Loaded = null;
  let pending = null;
  const preload = () => {
    if (!pending) {
      pending = load().then((module) => { Loaded = module.default; return module; });
      // A failed download may be retried by the next tap.
      pending.catch(() => { pending = null; });
    }
    return pending;
  };
  const Lazy = lazy(preload);
  function Page(props) {
    // Decided once per mount: switching component type later would remount the page.
    const [Ready] = useState(() => Loaded);
    return Ready ? <Ready {...props} /> : <Lazy {...props} />;
  }
  Page.preload = preload;
  return Page;
}
