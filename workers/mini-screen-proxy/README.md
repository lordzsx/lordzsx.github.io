# Mini-screen proxy (safe scaffold)

This Cloudflare Worker is optional. The My Zord mini-screen works without it
for sites that already allow embedding.

It deliberately does **not** remove `X-Frame-Options` or
`Content-Security-Policy`. Those headers are a site's security boundary;
stripping them to embed a third-party site is not supported.

## What it does

- Proxies only hosts listed in `ALLOWED_HOSTS`.
- Rejects non-HTTPS targets, credentials in URLs, and private/local hosts.
- Preserves upstream security headers.
- Optionally injects CSS/JS into HTML from allowlisted hosts.

Use it only for domains you own or domains that explicitly permit embedding.

## Deploy

```bash
cd workers/mini-screen-proxy
npx wrangler deploy
```

Then open:

```text
https://<worker-domain>/proxy?url=https%3A%2F%2Fyour-site.example%2Fpage
```

Set `ALLOWED_HOSTS=your-site.example` in `wrangler.toml` (or the dashboard)
before deploying.
