/**
 * Client-side incident monitor.
 *
 * It records real failures, separates network/offline failures from application
 * failures, groups repeats into fingerprints, and forwards reportable incidents
 * to the admin error inbox. Reports are best-effort: a failed report must never
 * break the app or create another report recursively.
 */
import { APP_VERSION } from './releaseNotes.js';

export const ERROR_EVENT = 'zord:app-error';
const LOCAL_KEY = 'zord_error_reports_local';
const SENT_KEY = 'zord_error_reports_sent';
const MAX_LOCAL = 30;
const DEDUPE_MS = 5 * 60 * 1000;
let installed = false;
let sending = false;
let nativeFetchRef = null;

async function probeConnectivity() {
  if (typeof window === 'undefined') return true;
  const fetchImpl = nativeFetchRef;
  if (!fetchImpl) return navigator.onLine !== false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetchImpl('/version.json?_zord_probe=' + Date.now(), {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);
    return Boolean(response);
  } catch {
    return false;
  }
}

export const AGENTS = {
  'media-agent': { ar: 'وكيل الوسائط والمشغل', en: 'Media & player agent' },
  'manga-agent': { ar: 'وكيل المانجا والقارئ', en: 'Manga & reader agent' },
  'auth-agent': { ar: 'وكيل الحساب والدخول', en: 'Auth & account agent' },
  'catalog-agent': { ar: 'وكيل البحث والمصادر', en: 'Search & catalog agent' },
  'data-agent': { ar: 'وكيل البيانات والمزامنة', en: 'Data & sync agent' },
  'release-agent': { ar: 'وكيل الإصدارات والتحميل', en: 'Release & loading agent' },
  'frontend-agent': { ar: 'وكيل الواجهة', en: 'Frontend agent' },
  'triage-agent': { ar: 'وكيل الفرز الأولي', en: 'First-triage agent' },
};

function safeText(value, max = 4000) {
  if (value == null) return '';
  const text = typeof value === 'string' ? value : String(value?.message || value);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function safeUrl(value) {
  try {
    const url = new URL(value, window.location.origin);
    return `${url.origin}${url.pathname}`;
  } catch {
    return '';
  }
}

function readJson(key, fallback) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return parsed ?? fallback;
  } catch { return fallback; }
}

function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full */ }
}

function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function routeNow() {
  try { return `${window.location.pathname}${window.location.search}`; } catch { return ''; }
}

function languageNow() {
  try {
    return localStorage.getItem('zord_lang')
      || localStorage.getItem('zord_pref_zord_lang')
      || document.documentElement.lang
      || 'ar';
  } catch { return 'ar'; }
}

function sanitize(value, depth = 0) {
  if (value == null) return value;
  if (depth > 2) return '[truncated]';
  if (typeof value === 'string') return safeText(value, 1000);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitize(item, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (/token|auth|secret|password|email|session|cookie|jwt|apikey|api_key/i.test(key)) continue;
      out[key] = sanitize(item, depth + 1);
    }
    return out;
  }
  return safeText(value);
}

/** Classify a failure before deciding whether it is an app incident or a network condition. */
export function classifyError(error, context = {}) {
  const message = safeText(error?.message || error, 2000);
  const stack = safeText(error?.stack, 6000);
  const hay = `${message} ${stack} ${context.source || ''} ${context.operation || ''}`.toLowerCase();
  const status = Number(context.status || error?.status || 0);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (offline) {
    return { category: 'network', reportable: false, ignored: false, severity: 'warning', confidence: 0.99, offline };
  }
  if (/aborterror|the operation was aborted|fetch is aborted/.test(hay)) {
    return { category: 'network', reportable: false, ignored: true, severity: 'warning', confidence: 0.95, offline };
  }
  if (/resizeobserver loop|script error\.?$/.test(hay)) {
    return { category: 'unknown', reportable: false, ignored: true, severity: 'warning', confidence: 0.8 };
  }
  if (/chunkloaderror|loading chunk|dynamically imported module|importing a module script failed|error loading dynamically imported module|failed to fetch dynamically imported module/.test(hay)) {
    return { category: 'build', reportable: true, ignored: false, severity: 'fatal', confidence: 0.95 };
  }
  if (/aborterror|the operation was aborted|failed to fetch|networkerror|load failed|network request failed|fetch failed|err_network|err_internet|err_connection|dns|timed? out|timeout|socket|econnreset/.test(hay)) {
    return { category: 'network', reportable: false, ignored: false, severity: 'warning', confidence: 0.99, offline };
  }
  if (status >= 500 || /http 5\d\d|bad gateway|service unavailable|gateway timeout|internal server error|not implemented/.test(hay)) {
    return { category: 'server', reportable: true, ignored: false, severity: 'error', confidence: 0.9 };
  }
  if (status === 401 || status === 403 || /unauthorized|not authenticated|invalid login|jwt|refresh token|session expired|permission denied|rls|row level security/.test(hay)) {
    return { category: 'auth', reportable: true, ignored: false, severity: 'warning', confidence: 0.85 };
  }
  if (/quotaexceeded|quota exceeded|storage full|indexeddb|localstorage|database|postgrest|supabase|constraint|duplicate key/.test(hay)) {
    return { category: 'data', reportable: true, ignored: false, severity: 'error', confidence: 0.8 };
  }
  if (context.kind === 'media' || /hls|m3u8|sourcebuffer|mediaerror|decode|videoerror|audioerror|notsupported|play\(\)|stream/.test(hay)) {
    return { category: 'media', reportable: true, ignored: false, severity: 'error', confidence: 0.9 };
  }
  if (/manga|reader|chapter page|image failed|page failed/.test(hay)) {
    return { category: 'reader', reportable: true, ignored: false, severity: 'error', confidence: 0.75 };
  }
  if (/permission|notallowed|blocked by|denied/.test(hay)) {
    return { category: 'permission', reportable: false, ignored: false, severity: 'warning', confidence: 0.7 };
  }
  if (/cannot read|undefined is not|is not a function|react|hook|component|rendering|render/.test(hay)) {
    return { category: 'ui', reportable: true, ignored: false, severity: 'error', confidence: 0.8 };
  }
  return { category: 'app', reportable: true, ignored: false, severity: 'error', confidence: 0.55 };
}

/** Assign an incident to the maintenance agent best suited to fix it. */
export function triageError(classification, error, context = {}) {
  const message = safeText(error?.message || error || context.details, 2000).toLowerCase();
  const route = String(context.route || routeNow()).toLowerCase();
  let agent = 'triage-agent';
  if (classification.category === 'media' || /watch|player|episode|video|hls|stream/.test(`${message} ${route}`)) agent = 'media-agent';
  else if (classification.category === 'reader' || /read|manga|chapter/.test(`${message} ${route}`)) agent = 'manga-agent';
  else if (classification.category === 'auth' || /login|auth|account|profile/.test(`${message} ${route}`)) agent = 'auth-agent';
  else if (/search|discover|source|anilist|jikan|mangadex|comix|catalog/.test(`${message} ${route}`)) agent = 'catalog-agent';
  else if (classification.category === 'data' || /library|sync|storage|preference/.test(`${message} ${route}`)) agent = 'data-agent';
  else if (classification.category === 'build') agent = 'release-agent';
  else if (classification.category === 'ui' || classification.category === 'app') agent = 'frontend-agent';

  const cause = {
    ar: classification.offline
      ? 'الجهاز غير متصل بالإنترنت؛ لا يبدو أن هذا عطل في الكود.'
      : classification.category === 'network'
        ? 'الاتصال بالإنترنت يعمل، لكن الطلب فشل. السبب المحتمل حجب CORS أو تعطّل المصدر أو انقطاع مؤقت في الخادم.'
        : 'فشل غير متوقع في مسار التنفيذ، ويحتاج إلى فحص السجل والسياق.',
    en: classification.offline
      ? 'The device is offline; this does not look like a code failure.'
      : classification.category === 'network'
        ? 'The internet connection works, but the request failed. The likely cause is CORS blocking, a source outage, or a temporary server failure.'
        : 'An unexpected failure in the execution path; the log and context need review.',
  };
  const steps = {
    ar: ['إعادة إنتاج الخطأ على نفس الصفحة', 'فحص آخر تغيير مرتبط بالمسار', 'إصلاح السبب ثم اختبار الحالة الطبيعية وحالة الفشل'],
    en: ['Reproduce the failure on the same route', 'Review the latest change touching that path', 'Fix the cause and test both success and failure states'],
  };
  if (classification.category === 'media') {
    steps.ar = ['فحص رابط البث وترويسات CORS', 'تجربة مصدر بديل ثم إعادة المحاولة', 'التحقق من دعم المتصفح لصيغة الفيديو'];
    steps.en = ['Check the stream URL and CORS headers', 'Try another source and retry', 'Verify browser support for the media format'];
  } else if (classification.category === 'reader') {
    steps.ar = ['فحص استجابة الفصول وصور الصفحات', 'التحقق من مصدر MangaDex/المصدر البديل', 'اختبار إعادة المحاولة على فصلين مختلفين'];
    steps.en = ['Check the chapter and page-image responses', 'Verify the MangaDex/fallback source', 'Test retry on two different chapters'];
  } else if (classification.category === 'auth') {
    steps.ar = ['فحص حالة الجلسة وصلاحية التوكن', 'التحقق من سياسات RLS', 'اختبار الدخول على حساب جديد وحساب قائم'];
    steps.en = ['Check session state and token validity', 'Review RLS policies', 'Test sign-in with a new and an existing account'];
  } else if (classification.category === 'build') {
    steps.ar = ['فحص نسخة الأصول المخزنة مؤقتاً', 'تأكيد أن index.html يشير إلى chunks موجودة', 'إعادة البناء ونشر الأصول الجديدة'];
    steps.en = ['Check cached asset versions', 'Confirm index.html points to existing chunks', 'Rebuild and publish the new assets'];
  }

  return {
    agent,
    agentLabel: AGENTS[agent],
    confidence: classification.confidence,
    category: classification.category,
    severity: classification.severity,
    likelyCause: cause,
    steps,
    triagedAt: new Date().toISOString(),
  };
}

export function buildDiagnosticText({ error, details, context, triage, reportId } = {}) {
  const err = error instanceof Error ? error : null;
  const message = safeText(details || err?.message || error || '', 4000);
  const stack = safeText(err?.stack, 8000);
  const lines = [
    'My Zord diagnostic report',
    `Version: ${APP_VERSION}`,
    `Time: ${new Date().toISOString()}`,
    `Route: ${routeNow()}`,
    `Online: ${typeof navigator !== 'undefined' ? navigator.onLine : 'unknown'}`,
    `Language: ${languageNow()}`,
    `User agent: ${typeof navigator !== 'undefined' ? navigator.userAgent : ''}`,
  ];
  if (reportId) lines.push(`Report id: ${reportId}`);
  if (triage?.agent) lines.push(`Assigned agent: ${triage.agent}`);
  if (context) lines.push(`Context: ${JSON.stringify(sanitize(context), null, 2)}`);
  if (message) lines.push('', 'Message:', message);
  if (stack) lines.push('', 'Stack:', stack);
  return lines.join('\n');
}

function pushLocal(payload) {
  const list = readJson(LOCAL_KEY, []);
  const next = [payload, ...(Array.isArray(list) ? list : [])].slice(0, MAX_LOCAL);
  writeJson(LOCAL_KEY, next);
}

export function getLocalReports() {
  const list = readJson(LOCAL_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function clearLocalReports() {
  try { localStorage.removeItem(LOCAL_KEY); } catch { /* ignore */ }
}

function shouldSend(fingerprint) {
  const sent = readJson(SENT_KEY, {});
  const last = Number(sent?.[fingerprint] || 0);
  if (Date.now() - last < DEDUPE_MS) return false;
  sent[fingerprint] = Date.now();
  const keys = Object.keys(sent).sort((a, b) => sent[b] - sent[a]).slice(0, 80);
  writeJson(SENT_KEY, Object.fromEntries(keys.map((k) => [k, sent[k]])));
  return true;
}

async function sendPayload(payload) {
  sending = true;
  try {
    const endpoint = (import.meta.env || {}).VITE_ERROR_REPORT_ENDPOINT;
    if (endpoint) {
      await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      });
      return true;
    }
    const { supabase } = await import('@/api/base44Client');
    const { data } = await supabase.auth.getSession();
    const userId = data?.session?.user?.id || null;
    const { error } = await supabase.from('app_error_reports').insert({ ...payload, user_id: userId });
    if (error) throw error;
    return true;
  } catch (err) {
    if (!/PGRST205|schema cache|does not exist/i.test(err?.message || '')) {
      console.warn('[errorMonitor] report was not delivered:', err?.message || err);
    }
    return false;
  } finally {
    sending = false;
  }
}

export function emitErrorEvent(payload, classification) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(ERROR_EVENT, { detail: { ...payload, classification } }));
  } catch { /* ignore */ }
}

/**
 * Record and (when appropriate) send an incident.
 * Network failures are kept local for diagnostics but are never uploaded as app bugs.
 */
export async function reportError({ error, details, source = 'runtime', context = {}, severity, notify = true, componentStack } = {}) {
  try {
    const message = safeText(details || error?.message || error || 'Unknown error', 2000);
    const classification = classifyError(error || details, context);
    if (classification.ignored) return { classification, sent: false };
    if (classification.category === 'network' && !classification.offline) {
      const reachable = await probeConnectivity();
      classification.verifiedOnline = reachable;
      if (reachable) classification.reportable = true;
    }
    const triage = triageError(classification, error || details, context);
    const route = context.route || routeNow();
    const stack = safeText(error?.stack, 8000);
    const fingerprint = hash(`${classification.category}|${message.replace(/\d+/g, '#').replace(/\s+/g, ' ').slice(0, 240)}|${stack.split('\n').slice(0, 3).join('|')}|${route}`);
    const payload = {
      fingerprint,
      category: classification.category,
      severity: severity || classification.severity,
      message,
      stack,
      component_stack: safeText(componentStack, 6000),
      route,
      url: typeof window !== 'undefined' ? safeUrl(window.location.href) : '',
      app_version: APP_VERSION,
      language: languageNow(),
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      online: typeof navigator !== 'undefined' ? navigator.onLine : null,
      context: sanitize({ ...context, source, verifiedOnline: classification.verifiedOnline }),
      triage,
      status: 'open',
      occurrences: 1,
      last_seen: new Date().toISOString(),
    };
    pushLocal(payload);
    if (notify) emitErrorEvent(payload, classification);
    const canUpload = classification.reportable
      && (typeof navigator === 'undefined' || navigator.onLine !== false);
    const sent = canUpload && shouldSend(fingerprint) ? await sendPayload(payload) : false;
    return { classification, triage, payload, sent };
  } catch (monitorError) {
    console.warn('[errorMonitor] monitor failure:', monitorError?.message || monitorError);
    return { classification: { category: 'unknown', reportable: false }, sent: false };
  }
}

export async function flushQueuedReports() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  const list = getLocalReports().filter((item) => (
    item.status === 'open'
    && item.fingerprint
    && (item.category !== 'network' || item.context?.verifiedOnline)
  ));
  let sent = 0;
  for (const item of list.slice(0, 5)) {
    if (shouldSend(item.fingerprint) && await sendPayload(item)) sent += 1;
  }
  return sent;
}

/** Install global runtime listeners once, in main.jsx, before React mounts. */
export function installGlobalErrorHandlers() {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (event) => {
    if (event.target && event.target !== window) return;
    reportError({
      error: event.error || new Error(event.message || 'Script error'),
      source: 'window.onerror',
      context: { filename: event.filename, line: event.lineno, column: event.colno },
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportError({ error: event.reason || new Error('Unhandled promise rejection'), source: 'unhandledrejection' });
  });

  const nativeFetch = window.fetch?.bind(window);
  nativeFetchRef = nativeFetch || null;
  if (nativeFetch) {
    window.fetch = async (...args) => {
      const input = args[0];
      const url = typeof input === 'string' ? input : input?.url || '';
      const method = String(args[1]?.method || input?.method || 'GET').toUpperCase();
      try {
        const response = await nativeFetch(...args);
        if (response.status >= 500 && !sending && !/app_error_reports|\/rest\/v1\//.test(url)) {
          reportError({
            details: `HTTP ${response.status} ${method} ${safeUrl(url)}`,
            source: 'fetch',
            notify: false,
            context: { status: response.status, method, endpoint: safeUrl(url) },
          });
        }
        return response;
      } catch (err) {
        if (!sending) {
          reportError({
            error: err,
            source: 'fetch',
            notify: false,
            context: { method, endpoint: safeUrl(url) },
          });
        }
        throw err;
      }
    };
  }

  window.addEventListener('online', () => { flushQueuedReports().catch(() => {}); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') flushQueuedReports().catch(() => {});
  });
}

export function subscribeErrorEvents(handler) {
  if (typeof window === 'undefined') return () => {};
  const listener = (event) => handler(event.detail);
  window.addEventListener(ERROR_EVENT, listener);
  return () => window.removeEventListener(ERROR_EVENT, listener);
}
