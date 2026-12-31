// The page turn being drawn now, if any. Work that can wait should wait for it,
// so the movement never loses a frame.
let turning = null;

export function setTurn(finished) {
  const done = Promise.race([finished.catch(() => {}), new Promise((end) => { setTimeout(end, 700); })]);
  turning = done;
  done.then(() => { if (turning === done) turning = null; });
}

/** Run `job` after the page has arrived; at the next frame when nothing is moving. */
export function afterTurn(job) {
  let live = true;
  const run = () => { if (live) job(); };
  if (turning) turning.then(run);
  else requestAnimationFrame(() => setTimeout(run, 0));
  return () => { live = false; };
}
