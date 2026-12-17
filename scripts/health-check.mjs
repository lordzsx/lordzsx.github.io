#!/usr/bin/env node
/**
 * health-check.mjs — catches a recurring class of breakage in this app: a
 * third-party source site (Mgeko, 3asq, witanime, …) changes its page markup
 * or CDN, and the client-side extraction in src/lib/smartSource.js silently
 * stops finding readable pages/video for it — the symptom a user actually
 * sees is chapters/episodes opening in an "open in your browser" fallback
 * instead of the in-app reader/player. This script's job is to catch that
 * class of regression before a user does.
 *
 * It was written after exactly this happened for Mgeko on 2026-12-17: Mgeko
 * moved its chapter images to a new CDN host (imgsrv5.com), and the fix
 * added a matching extraction pattern. Worth being precise about what this
 * script actually verifies, though: a controlled test afterwards showed
 * extractMedia() already recovered Mgeko's pages via its generic <img>-tag
 * scan even with that pattern removed again — so the exact mechanism behind
 * what the user saw in production (a different fetch path, a transient
 * proxy/anti-bot issue, a search-matching miss further up the pipeline, …)
 * was never fully pinned down. What this script DOES verify, reliably: that
 * extractMedia() — by whichever internal path — still returns real pages for
 * a pinned Mgeko chapter right now. That is a genuinely useful, narrower
 * claim than "this would have caught that exact incident", and it is the
 * claim this script actually stands behind.
 *
 * It runs the REAL extraction code (extractMedia / pageImages / findWorkLinks
 * from smartSource.js) against pinned, real sample pages — not a
 * reimplementation of the regexes, so it can never drift from what the app
 * actually does. Two tiers, cheapest/most-trustworthy first:
 *
 *   1. Deep check  — fetch a pinned real chapter/episode page and confirm
 *      extractMedia() still returns the expected kind (pages/video/embed)
 *      with a sane amount of content.
 *   2. Reachability — fetch the source's search/home page and confirm it
 *      still returns a real (non-error, non-trivial) response. Weaker
 *      signal, but still catches "the whole site moved or is down".
 *
 * CAVEAT this script is honest about: it runs from a datacenter IP (GitHub
 * Actions / a cloud sandbox), and some sites (notably prochan, which requires
 * solving a Cloudflare Turnstile challenge, and 9anime, whose episode list is
 * client-rendered after JS runs) cannot be meaningfully deep-checked with a
 * plain fetch from here. Those are marked reachability-only on purpose, not
 * because they're unimportant — see the per-source notes below. A
 * reachability-only source going red is a weaker signal than a deep-check
 * failure and deserves a skeptical second look (it may be this script being
 * blocked, not the site/app being broken) before anyone spends time on a fix.
 *
 * Usage: node scripts/health-check.mjs [--json]
 * Exit code: 0 if every deep check passed, 1 if any deep check failed.
 * (Reachability-only failures are reported but do not affect the exit code —
 * they are too noisy/false-positive-prone from a datacenter IP to gate on.)
 */

import { JSDOM } from 'jsdom';

// smartSource.js calls `new DOMParser()` as a browser global; provide one
// before importing it, the same shim jsdom documents for non-browser use.
const { window } = new JSDOM('');
global.DOMParser = window.DOMParser;

const { extractMedia, findWorkLinks } = await import('../src/lib/smartSource.js');
const { otherSourcesFor } = await import('../src/lib/sources.js');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

async function fetchText(url, { timeout = 15000, referer = '' } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, ...(referer ? { Referer: referer } : {}) },
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}

// ── Tier 1: deep checks — a pinned real chapter/episode page per source we
// can reach without a real browser. Picking a long-running, unlikely-to-
// vanish sample minimizes "the content disappeared" false alarms; a failure
// here almost always means the EXTRACTION, not the content, broke.
const DEEP_CHECKS = [
  {
    key: 'mgeko', kind: 'manga', expect: 'pages', minPages: 5,
    url: 'https://www.mgeko.cc/reader/en/solo-leveling-chapter-195-eng-li/',
    note: 'Non-external source: a failure here means chapters fall back to a blocked iframe / external-only view in the app, the same symptom as the 2026-12-17 incident (see the file header on what this check does and does not prove about that incident specifically).',
  },
  {
    key: 'anime4up', kind: 'anime', expect: ['video', 'embed', 'pages'], url: 'https://animee4up.com/episode/%d8%a7%d9%86%d9%85%d9%8a-%d9%88%d9%86-%d8%a8%d9%8a%d8%b3-one-piece-%d8%a7%d9%84%d8%ad%d9%84%d9%82%d8%a9-1180-%d9%85%d8%aa%d8%b1%d8%ac%d9%85%d8%a9/',
    note: 'external:true, and this site builds its real player after JS/a protected request, so a plain fetch is not expected to find actual video — this only checks that the page still parses as *something* rather than silently nothing ("none"). The app relies on its focused-iframe fallback for the real playback experience here, which this script cannot exercise without a real browser.',
  },
  {
    key: '3asq', kind: 'manga', expect: ['pages', 'embed', 'video'], url: 'https://3asq.online/manga/one-piece/1200/',
    note: 'external:true — same "parses as something" caveat as anime4up above.',
  },
];

// ── Tier 2: reachability-only. See the file header for why these sources
// aren't deep-checked (Turnstile, client-side-rendered chapter/episode
// lists, or no pinned sample found yet).
const REACHABILITY_CHECKS = [
  { key: 'witanime', kind: 'anime', url: 'https://witanime.site/search?q=naruto', why: 'no stable /episode/ link found from the homepage to pin' },
  { key: '9anime', kind: 'anime', url: 'https://9anime.org.lv/?s=naruto', why: 'episode list is rendered client-side after JS runs; needs a real browser to deep-check' },
  { key: 'prochan', kind: 'manga', url: 'https://procomic.net/ar/series?q=one+piece', why: 'its API requires solving a Cloudflare Turnstile challenge from a plain fetch' },
  {
    key: 'elftoon', kind: 'manga', url: 'https://elftoon.net/api/ai/search?q=naruto',
    why: "search API currently returns zero results for every query tried (even 'naruto'), on top of being hard to deep-check; worth a human look independent of this script",
    // A valid search reply here is a short JSON object, not a multi-KB HTML
    // page — the default byte-length heuristic below would misfire on it.
    validate: (text) => {
      try {
        const data = JSON.parse(text);
        return typeof data?.total === 'number' ? null : 'response is JSON but missing the expected "total" field';
      } catch { return 'response was not valid JSON'; }
    },
  },
  { key: 'comix', kind: 'manga', url: 'https://comix.li/browse?q=one+piece', why: 'client-rendered SPA shell; needs a real browser to deep-check' },
];

function kindOk(actual, expected) {
  return Array.isArray(expected) ? expected.includes(actual) : actual === expected;
}

async function runDeepCheck(check) {
  const sources = otherSourcesFor(check.kind);
  const known = sources.some((s) => s.key === check.key);
  if (!known) {
    return { ...check, pass: false, detail: `source key "${check.key}" no longer exists in src/lib/sources.js — update this script` };
  }
  try {
    const { ok, status, text } = await fetchText(check.url);
    if (!ok) return { ...check, pass: false, detail: `HTTP ${status} fetching the sample page` };
    const media = extractMedia(text, check.url, check.kind);
    if (!kindOk(media.kind, check.expect)) {
      return { ...check, pass: false, detail: `extractMedia() returned kind="${media.kind}", expected "${[].concat(check.expect).join('" or "')}"` };
    }
    if (check.minPages && (media.pages || []).length < check.minPages) {
      return { ...check, pass: false, detail: `only found ${media.pages.length} page(s), expected at least ${check.minPages}` };
    }
    const extra = media.kind === 'pages' ? `${media.pages.length} pages` : media.url;
    return { ...check, pass: true, detail: `kind="${media.kind}" (${extra})` };
  } catch (e) {
    return { ...check, pass: false, detail: `threw: ${e?.message || e}` };
  }
}

async function runReachabilityCheck(check) {
  const sources = otherSourcesFor(check.kind);
  const known = sources.some((s) => s.key === check.key);
  if (!known) {
    return { ...check, pass: false, detail: `source key "${check.key}" no longer exists in src/lib/sources.js — update this script` };
  }
  try {
    const { ok, status, text } = await fetchText(check.url);
    if (!ok) return { ...check, pass: false, detail: `HTTP ${status}` };
    if (check.validate) {
      const problem = check.validate(text);
      if (problem) return { ...check, pass: false, detail: problem };
      return { ...check, pass: true, detail: `HTTP ${status}, valid response` };
    }
    if (text.length < 200) return { ...check, pass: false, detail: `response was only ${text.length} bytes — likely an error/empty page` };
    // A loose signal that this still looks like real site content, not just
    // "technically 200 OK" (a Cloudflare challenge page, a maintenance page).
    const looksBlocked = /cloudflare.*(checking your browser|attention required)|just a moment/i.test(text);
    if (looksBlocked) return { ...check, pass: false, detail: 'response looks like a bot-protection challenge page, not the site' };
    return { ...check, pass: true, detail: `HTTP ${status}, ${text.length} bytes` };
  } catch (e) {
    return { ...check, pass: false, detail: `threw: ${e?.message || e}` };
  }
}

const asJson = process.argv.includes('--json');

const deepResults = await Promise.all(DEEP_CHECKS.map(runDeepCheck));
const reachResults = await Promise.all(REACHABILITY_CHECKS.map(runReachabilityCheck));

if (asJson) {
  console.log(JSON.stringify({ deep: deepResults, reachability: reachResults }, null, 2));
} else {
  console.log('=== Deep checks (trustworthy — these gate the exit code) ===');
  for (const r of deepResults) {
    console.log(`${r.pass ? '✅' : '❌'} ${r.key} (${r.kind}): ${r.detail}`);
    if (!r.pass) console.log(`   note: ${r.note}`);
  }
  console.log('\n=== Reachability-only checks (weaker signal, see --why) ===');
  for (const r of reachResults) {
    console.log(`${r.pass ? '✅' : '⚠️ '} ${r.key} (${r.kind}): ${r.detail}`);
    if (!r.pass) console.log(`   why this is reachability-only: ${r.why}`);
  }
}

const anyDeepFailed = deepResults.some((r) => !r.pass);
process.exit(anyDeepFailed ? 1 : 0);
