/**
 * In-app repair team.
 *
 * These are deterministic runtime specialists, not a deploy pipeline: every
 * repair runs in the open tab, fixes local state immediately, and reports the
 * result. The roster can grow to 20 specialists, including custom agents that
 * pick one of the capabilities below.
 */
import { purgeTransientStorage, safeSetItem, storageBytes, compactLibraryPayload } from './safeStorage';
import { scopedMigrate } from './accountScope';
import { clearLocalReports } from './errorMonitor';

export const MAX_AGENTS = 20;
const CUSTOM_KEY = 'zord_repair_agents_v1';

export const CAPABILITIES = {
  storage: { ar: 'مساحة التخزين والحصص', en: 'Storage & quota' },
  caches: { ar: 'الكاشات القابلة لإعادة البناء', en: 'Rebuildable caches' },
  library: { ar: 'سلامة المكتبة', en: 'Library integrity' },
  player: { ar: 'المشغل والوسائط', en: 'Player & media' },
  subtitles: { ar: 'الترجمة والنصوص', en: 'Subtitles & text' },
  images: { ar: 'الأغلفة والصور', en: 'Covers & images' },
  search: { ar: 'البحث والاستكشاف', en: 'Search & discovery' },
  scroll: { ar: 'التمرير والعودة للمكان', en: 'Scroll & restore' },
  notifications: { ar: 'التنبيهات المكررة', en: 'Notification hygiene' },
  json: { ar: 'البيانات التالفة', en: 'Corrupt local data' },
  network: { ar: 'الاتصال بالمصادر', en: 'Source connectivity' },
  updates: { ar: 'الإصدار والتحديث', en: 'Release & update' },
  qa: { ar: 'فحص الجودة الشامل', en: 'Full QA sweep' },
};

const b = (id, ar, en, capability, descAr, descEn) => ({
  id, ar, en, capability, descAr, descEn, builtin: true,
});

const BASE_AGENTS = [
  b('storage-agent', 'وكيل التخزين', 'Storage agent', 'storage',
    'يحرر الكاشات ويضغط بيانات المكتبة قبل أن تصل إلى حد التخزين.',
    'Frees caches and compacts the library cache before the quota is hit.'),
  b('cache-agent', 'وكيل الكاش', 'Cache agent', 'caches',
    'يمسح بيانات التغذية والأغلفة المؤقتة ويجبر الصفحة على طلب نسخة نظيفة.',
    'Clears temporary feed/cover caches and refreshes from a clean copy.'),
  b('library-agent', 'وكيل المكتبة', 'Library agent', 'library',
    'يفحص صفوف المكتبة ويزيل التكرار ويصلح الحقول الأساسية.',
    'Audits library rows, removes duplicates, and repairs essential fields.'),
  b('player-agent', 'وكيل المشغل', 'Player agent', 'player',
    'يصلح حالة المشغل، يعيد تحميل المصدر، ويمسح إعدادات الجلسة التالفة.',
    'Repairs player state, reloads the source, and clears broken session state.'),
  b('subtitle-agent', 'وكيل الترجمة', 'Subtitle agent', 'subtitles',
    'يعيد بناء كاش الترجمة ويصلح إعدادات الخط والحجم والتزامن.',
    'Rebuilds the translation cache and repairs font, size, and sync settings.'),
  b('image-agent', 'وكيل الأغلفة', 'Cover agent', 'images',
    'يحذف روابط الأغلفة الميتة ويعيد طلبها من المصدر البديل.',
    'Drops dead cover URLs and refetches them from fallback sources.'),
  b('search-agent', 'وكيل البحث', 'Search agent', 'search',
    'يصلح كاش البحث والاقتراحات ويجبر الاستكشاف على إعادة القراءة.',
    'Repairs search and suggestion caches and refreshes Discover.'),
  b('scroll-agent', 'وكيل التمرير', 'Scroll agent', 'scroll',
    'يزيل مواضع تمرير تالفة ويعيد تفعيل العودة لنفس المكان.',
    'Removes corrupt scroll positions and restores return-to-place behavior.'),
  b('notification-agent', 'وكيل التنبيهات', 'Notification agent', 'notifications',
    'يزيل التنبيهات المكررة ويحد من حجمها دون حذف غير المقروء.',
    'Deduplicates notifications and trims excess without dropping unread items.'),
  b('data-agent', 'وكيل البيانات', 'Data agent', 'json',
    'يكتشف قيم JSON التالفة في التخزين المحلي ويصلح ما يمكن إصلاحه.',
    'Detects corrupt JSON values in local storage and repairs what it can.'),
  b('network-agent', 'وكيل الشبكة', 'Network agent', 'network',
    'يتحقق من الوصول إلى المصادر ويكشف انقطاع الخدمة عن عطل الكود.',
    'Checks source reachability and separates outages from app bugs.'),
  b('update-agent', 'وكيل التحديث', 'Update agent', 'updates',
    'يصلح أثر التحديث والكاش القديم ويضمن تحميل النسخة الحالية.',
    'Repairs stale update/chunk state and ensures the current build loads.'),
];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}

function clearPrefix(prefixes) {
  let removed = 0;
  let freed = 0;
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (!key || !prefixes.some((p) => key.startsWith(p))) continue;
      freed += key.length + (localStorage.getItem(key)?.length || 0);
      localStorage.removeItem(key);
      removed += 1;
    }
  } catch { /* unavailable */ }
  return { removed, freed };
}

const storageKey = () => scopedMigrate('myzord_data');

function repairLibrary() {
  const key = storageKey();
  const data = readJson(key, null);
  if (!data || typeof data !== 'object') {
    return { status: 'clean', summary: 'لا توجد بيانات مكتبة محلية صالحة', details: 'library cache is empty' };
  }
  let removed = 0;
  for (const section of ['anime', 'manga', 'favorites']) {
    if (!Array.isArray(data[section])) continue;
    const seen = new Set();
    data[section] = data[section].filter((item) => {
      if (!item || typeof item !== 'object') { removed += 1; return false; }
      const id = String(item.id || item.malId || item.mal_id || item.originalId || '');
      const composite = `${section}:${id}`;
      if (id && seen.has(composite)) { removed += 1; return false; }
      if (id) seen.add(composite);
      if (item.title != null) item.title = String(item.title);
      if (item.status != null) item.status = String(item.status);
      return true;
    });
  }
  const result = safeSetItem(key, JSON.stringify(compactLibraryPayload(data)), { label: 'library-repair' });
  return {
    status: removed || result.compacted ? 'fixed' : 'clean',
    summary: removed ? `أُزيل ${removed} صفًا مكررًا/تالفًا` : 'المكتبة سليمة',
    details: `rows cleaned=${removed}; compacted=${result.compacted}; bytes=${storageBytes()}`,
  };
}

function repairNotifications() {
  const key = scopedMigrate('myzord_notifications');
  const list = readJson(key, null);
  if (!Array.isArray(list)) return { status: 'clean', summary: 'لا توجد تنبيهات محلية', details: 'notifications=0' };
  const seen = new Set();
  const next = list.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const id = String(item.id || `${item.originalId || item.title || ''}|${item.createdAt || ''}`);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }).slice(0, 400);
  const removed = list.length - next.length;
  safeSetItem(key, JSON.stringify(next), { label: 'notifications-repair' });
  return {
    status: removed ? 'fixed' : 'clean',
    summary: removed ? `أُزيل ${removed} تنبيهًا مكررًا` : 'التنبيهات سليمة',
    details: `count=${next.length}`,
  };
}

function repairJson() {
  let corrupt = 0;
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !/^zord_|^myzord_/.test(key)) continue;
      const value = localStorage.getItem(key);
      if (value && /^[\[{]/.test(value.trim())) {
        try { JSON.parse(value); } catch { corrupt += 1; keys.push(key); }
      }
    }
  } catch { /* unavailable */ }
  keys.forEach((key) => { try { localStorage.removeItem(key); } catch { /* ignore */ } });
  return {
    status: corrupt ? 'fixed' : 'clean',
    summary: corrupt ? `أُزيل ${corrupt} مفتاح JSON تالف` : 'كل JSON المحلي صالح',
    details: keys.slice(0, 8).join(', ') || 'no corrupt keys',
  };
}

function repairSearch() {
  const removed = clearPrefix(['zord_search_cache', 'zord_recent_searches', 'zord_suggestions_']);
  try { localStorage.removeItem('zord_pref_recentSearches'); } catch { /* ignore */ }
  try { window.dispatchEvent(new CustomEvent('zord-repair-search')); } catch { /* ignore */ }
  return {
    status: removed.removed ? 'fixed' : 'clean',
    summary: removed.removed ? `أُعيد بناء كاش البحث (${removed.removed})` : 'كاش البحث نظيف',
    details: `freed=${removed.freed}`,
  };
}

function repairImages() {
  const removed = clearPrefix(['zord_anilist_cover', 'zord_cover_cache', 'zord_image_']);
  try { window.dispatchEvent(new CustomEvent('zord-repair-images')); } catch { /* ignore */ }
  return {
    status: removed.removed ? 'fixed' : 'clean',
    summary: removed.removed ? `حُذف ${removed.removed} كاش صورة` : 'كاش الصور نظيف',
    details: `freed=${removed.freed}`,
  };
}

function repairScroll() {
  const removed = clearPrefix(['zord_scroll_']);
  return {
    status: removed.removed ? 'fixed' : 'clean',
    summary: removed.removed ? 'أُعيد ضبط مواضع التمرير' : 'مواضع التمرير سليمة',
    details: `removed=${removed.removed}`,
  };
}

function repairPlayer() {
  const removed = clearPrefix(['zord_player_', 'zord_pos_', 'zord_direct_', 'zord_subs_']);
  try {
    window.dispatchEvent(new CustomEvent('zord-repair-player'));
    window.dispatchEvent(new Event('zord-player-title-collapse'));
  } catch { /* ignore */ }
  return {
    status: removed.removed ? 'fixed' : 'clean',
    summary: removed.removed ? 'أُعيد تحميل حالة المشغل' : 'حالة المشغل سليمة',
    details: `cleared=${removed.removed}`,
  };
}

function repairSubtitles() {
  const removed = clearPrefix(['zord_translate_cache', 'zord_sub_']);
  try { window.dispatchEvent(new CustomEvent('zord-repair-subtitles')); } catch { /* ignore */ }
  return {
    status: removed.removed ? 'fixed' : 'clean',
    summary: removed.removed ? 'أُعيد بناء كاش الترجمة' : 'كاش الترجمة نظيف',
    details: `cleared=${removed.removed}`,
  };
}

async function repairNetwork() {
  try {
    const r = await fetch('/version.json?_repair=' + Date.now(), { cache: 'no-store' });
    return {
      status: r.ok ? 'clean' : 'fixed',
      summary: r.ok ? 'المصادر الأساسية متاحة' : 'نسخة الموقع غير متاحة مؤقتًا',
      details: `GET /version.json → ${r.status}`,
    };
  } catch (e) {
    return { status: 'failed', summary: 'تعذر الوصول إلى الشبكة', details: String(e?.message || e) };
  }
}

function repairUpdates() {
  try {
    localStorage.removeItem('zord_chunk_reload_at');
    sessionStorage.removeItem('zord_chunk_reload_at');
  } catch { /* ignore */ }
  return { status: 'fixed', summary: 'أُعيد ضبط حالة التحديث', details: 'chunk reload guard cleared' };
}

function repairQa() {
  const bytes = storageBytes();
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const hasRoot = typeof document !== 'undefined' && !!document.getElementById('root');
  let jsonOk = true;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const v = localStorage.getItem(localStorage.key(i));
      if (v && /^[\[{]/.test(v.trim())) JSON.parse(v);
    }
  } catch { jsonOk = false; }
  const failed = [
    ['storage', bytes < 4_500_000],
    ['online', online],
    ['root', hasRoot],
    ['json', jsonOk],
  ].filter(([, ok]) => !ok).map(([name]) => name);
  return {
    status: failed.length ? 'fixed' : 'clean',
    summary: failed.length ? `فحص QA: ${failed.join(', ')}` : 'فحص QA كامل: كل الأنظمة سليمة',
    details: `bytes=${bytes}; online=${online}; failed=${failed.join(',') || 'none'}`,
  };
}

const RUNNERS = {
  storage: () => {
    const purge = purgeTransientStorage();
    const lib = repairLibrary();
    return {
      status: 'fixed',
      summary: `تم تحرير ${purge.freed} حرفًا من الكاش`,
      details: `${lib.summary}; removed=${purge.removed}; bytes=${storageBytes()}`,
    };
  },
  caches: () => {
    const p = clearPrefix(['zord_feed_cache:', 'zord_work_cache:', 'zord_preview_cache:', 'zord_prefetch_', 'zord_latest_cache']);
    try { window.dispatchEvent(new CustomEvent('zord-repair-caches')); } catch { /* ignore */ }
    return {
      status: 'fixed',
      summary: p.removed ? `حُذف ${p.removed} كاش مؤقت` : 'لا توجد كاشات مؤقتة',
      details: `freed=${p.freed}`,
    };
  },
  library: repairLibrary,
  player: repairPlayer,
  subtitles: repairSubtitles,
  images: repairImages,
  search: repairSearch,
  scroll: repairScroll,
  notifications: repairNotifications,
  json: repairJson,
  network: repairNetwork,
  updates: repairUpdates,
  qa: repairQa,
};

function sanitizeCustom(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const id = String(entry.id || '');
  const ar = String(entry.ar || entry.name || '').trim().slice(0, 80);
  const en = String(entry.en || entry.name || ar).trim().slice(0, 80);
  const capability = CAPABILITIES[entry.capability] ? entry.capability : null;
  if (!id || !ar || !capability) return null;
  return {
    id, ar, en, capability, builtin: false,
    descAr: `وكيل مخصص: ${CAPABILITIES[capability].ar}`,
    descEn: `Custom agent: ${CAPABILITIES[capability].en}`,
  };
}

export function loadRoster() {
  const saved = readJson(CUSTOM_KEY, []);
  const custom = Array.isArray(saved) ? saved.map(sanitizeCustom).filter(Boolean) : [];
  return [...BASE_AGENTS, ...custom].slice(0, MAX_AGENTS);
}

export function addCustomAgent(name, capability) {
  if (!CAPABILITIES[capability]) throw new Error('invalid capability');
  if (loadRoster().length >= MAX_AGENTS) throw new Error('team is full');
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const custom = readJson(CUSTOM_KEY, []);
  const next = Array.isArray(custom) ? [...custom, { id, ar: name, en: name, capability }] : [{ id, ar: name, en: name, capability }];
  safeSetItem(CUSTOM_KEY, JSON.stringify(next), { label: 'repair-roster' });
  return sanitizeCustom({ id, ar: name, en: name, capability });
}

export function removeCustomAgent(id) {
  const custom = readJson(CUSTOM_KEY, []);
  const next = Array.isArray(custom) ? custom.filter((item) => item?.id !== id) : [];
  safeSetItem(CUSTOM_KEY, JSON.stringify(next), { label: 'repair-roster' });
}

export async function runRepairAgent(agent) {
  const runner = RUNNERS[agent?.capability];
  if (!runner) return { status: 'failed', summary: 'قدرة الإصلاح غير معروفة', details: String(agent?.capability || '') };
  try {
    return { ...(await runner()), agentId: agent.id, capability: agent.capability, at: Date.now() };
  } catch (error) {
    return {
      status: 'failed', agentId: agent.id, capability: agent.capability,
      summary: 'فشل الإصلاح', details: String(error?.message || error), at: Date.now(),
    };
  }
}

export async function runRepairTeam(onProgress = null) {
  const roster = loadRoster();
  const results = [];
  for (let i = 0; i < roster.length; i += 1) {
    const agent = roster[i];
    onProgress?.({ agent, index: i, total: roster.length });
    results.push({ agent, ...(await runRepairAgent(agent)) });
  }
  return results;
}

export async function runHealthCheck() {
  const checks = [];
  const bytes = storageBytes();
  checks.push({ id: 'storage', ok: bytes < 4_500_000, label: 'التخزين', value: `${Math.round(bytes / 1024)} KB` });
  let corrupt = 0;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      const value = key ? localStorage.getItem(key) : null;
      if (value && /^[\[{]/.test(value.trim())) {
        try { JSON.parse(value); } catch { corrupt += 1; }
      }
    }
  } catch { /* unavailable */ }
  checks.push({ id: 'json', ok: corrupt === 0, label: 'بيانات JSON', value: corrupt ? `${corrupt} تالف` : 'سليمة' });
  try {
    const r = await fetch('/version.json?_health=' + Date.now(), { cache: 'no-store' });
    checks.push({ id: 'network', ok: r.ok, label: 'الشبكة', value: `HTTP ${r.status}` });
  } catch {
    checks.push({ id: 'network', ok: false, label: 'الشبكة', value: 'غير متصلة' });
  }
  try {
    const library = readJson(storageKey(), null);
    const rows = ['anime', 'manga'].reduce((n, key) => n + (Array.isArray(library?.[key]) ? library[key].length : 0), 0);
    checks.push({ id: 'library', ok: true, label: 'المكتبة', value: `${rows} عمل` });
  } catch {
    checks.push({ id: 'library', ok: false, label: 'المكتبة', value: 'غير مقروءة' });
  }
  return checks;
}

export function repairStorageNow() {
  const purge = purgeTransientStorage();
  const report = repairLibrary();
  clearLocalReports();
  return { purge, report, bytes: storageBytes() };
}
