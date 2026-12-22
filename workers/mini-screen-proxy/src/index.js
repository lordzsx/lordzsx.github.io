/**
 * Safe mini-screen proxy for My Zord.
 *
 * This worker is deliberately NOT a header-stripping proxy. It preserves
 * X-Frame-Options and Content-Security-Policy. It only fetches hosts in
 * ALLOWED_HOSTS, so use it for sites you own or sites that explicitly allow
 * embedding. Bypassing another site's frame protections is not supported.
 *
 * Request shape: https://<worker>/proxy?url=https%3A%2F%2Fexample.com%2Fpage
 */

const PRIVATE_HOST = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i;

function json(message, status = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function allowedHosts(env) {
  return String(env.ALLOWED_HOSTS || '')
    .split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
}

function isAllowedHost(hostname, env) {
  const host = String(hostname || '').toLowerCase();
  return !!host && !PRIVATE_HOST.test(host) && allowedHosts(env).includes(host);
}

function targetUrl(request, env) {
  const raw = new URL(request.url).searchParams.get('url') || '';
  let target;
  try { target = new URL(raw); } catch { return null; }
  if (target.protocol !== 'https:') return null;
  if (target.username || target.password) return null;
  if (!isAllowedHost(target.hostname, env)) return null;
  return target;
}

function injectHead(response, target, env) {
  const css = String(env.INJECT_CSS || '').trim();
  const js = String(env.INJECT_JS || '').trim();
  if (!css && !js) return response;
  return new HTMLRewriter()
    .on('head', {
      element(element) {
        element.append(`<base href="${target.href}">`, { html: true });
        if (css) element.append(`<style>${css}</style>`, { html: true });
        if (js) element.append(`<script>${js}</script>`, { html: true });
      },
    })
    .transform(response);
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return json('Method not allowed', 405);
    const target = targetUrl(request, env);
    if (!target) return json('Target host is not allowed. Add it to ALLOWED_HOSTS.', 403);

    const upstream = await fetch(target, {
      method: request.method,
      redirect: 'follow',
      headers: {
        accept: request.headers.get('accept') || '*/*',
        'accept-language': request.headers.get('accept-language') || 'en',
        'user-agent': request.headers.get('user-agent') || 'MyZordMiniScreen/1.0',
      },
    });

    // A redirect must not turn an allowlisted URL into an arbitrary SSRF.
    if (!isAllowedHost(new URL(upstream.url).hostname, env)) {
      return json('Upstream redirected to a host that is not allowed.', 403);
    }

    const headers = new Headers(upstream.headers);
    headers.set('x-mini-screen-proxy', 'safe');
    headers.delete('set-cookie');
    const response = new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
    const type = headers.get('content-type') || '';
    return type.includes('text/html') ? injectHead(response, target, env) : response;
  },
};
