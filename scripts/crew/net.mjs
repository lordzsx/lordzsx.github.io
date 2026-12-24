/** AniList, and this run's own GitHub identity. */
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export async function ask(query, variables = {}) {
  for (let i = 0; ; i += 1) {
    const r = await fetch('https://graphql.anilist.co', {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables }),
    });
    if (r.ok) { await wait(1500); return (await r.json()).data; }
    if (i === 3 || (r.status !== 429 && r.status < 500)) throw new Error(`AniList ${r.status} ${(await r.text()).slice(0, 200)}`);
    await wait(Math.min(Number(r.headers.get('retry-after')) || 10, 70) * 1000);
  }
}

let kept = null;
/** Proves the workflow to our function. Short lived, so it is renewed. */
export async function runnerToken(audience) {
  if (kept && Date.now() - kept.at < 3 * 60 * 1000) return kept.value;
  const r = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${audience}`, { headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  const { value } = await r.json();
  console.log(`::add-mask::${value}`);
  kept = { value, at: Date.now() };
  return value;
}
