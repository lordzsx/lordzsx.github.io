import { say } from './quiet.mjs';

// Talks to the `whatsapp` function as this workflow run. The proof is a
// short-lived GitHub OIDC token, so the repository stores no secret.
const ENDPOINT = 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/whatsapp';

export async function api(action, body = {}) {
  let last;
  for (let i = 0; i < 4; i += 1) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 3000 * i));
    try {
      const auth = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=my-zord-whatsapp`, { headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
      const { value } = await auth.json();
      say(`::add-mask::${value}`);
      const r = await fetch(ENDPOINT, {
        method: 'POST',
        signal: AbortSignal.timeout(30_000),
        headers: { 'Content-Type': 'application/json', 'x-runner-token': value },
        body: JSON.stringify({ ...body, action }),
      });
      if (r.ok) return await r.json();
      last = new Error(`${action} ${r.status}`);
      last.code = r.status;
      if (r.status < 500) break;
    } catch (e) { last = e; }
  }
  throw last;
}
