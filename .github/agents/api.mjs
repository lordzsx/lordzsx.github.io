// Talks to the site-agents function as this workflow run. The proof is a
// short-lived GitHub OIDC token, so the repository stores no Supabase secret.
const ENDPOINT = 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/site-agents';

async function oidc() {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const r = await fetch(`${url}&audience=my-zord-site-agents`, { headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  if (!r.ok) throw new Error(`oidc ${r.status}`);
  const { value } = await r.json();
  console.log(`::add-mask::${value}`);
  return value;
}

export async function call(action, body = {}) {
  let last;
  for (let i = 0; i < 4; i += 1) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 4000 * i));
    try {
      const r = await fetch(ENDPOINT, {
        method: 'POST',
        signal: AbortSignal.timeout(30_000),
        headers: { 'Content-Type': 'application/json', 'x-runner-token': await oidc() },
        body: JSON.stringify({ ...body, action }),
      });
      if (r.ok) return await r.json();
      last = new Error(`site-agents ${action}: ${r.status}`);
      if (r.status < 500) break;
    } catch (e) { last = e; }
  }
  throw last;
}
