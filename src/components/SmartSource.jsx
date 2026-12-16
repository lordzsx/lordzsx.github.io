/**
 * SmartSource — a source opens as a native player/reader, not as a website.
 *
 * search page → matching work → episode/chapter → only the video or pages.
 * The page is read through smartSource's reader relay; the app never injects
 * the remote HTML, only renders the extracted media URLs in its own UI.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadHls } from '../lib/loadHls';
import {
  ChevronLeft, Film, Loader2, RefreshCw, Search,
  Sparkles, TriangleAlert, X, BookOpen, Link2, ExternalLink,
} from 'lucide-react';
import { findChapters, findAllChaptersUrl, findNextPage, findSearchFormUrl, findSiteEntry, findWorkLinks, extractMedia, mediaError, smartPage } from '../lib/smartSource';
import { isBlocked } from '../lib/contentFilter';
import { resolveAutoSource } from '../lib/autoSource';
import { saveContinue, ensureContinue } from '../lib/continueStore';
import MangaReader from './MangaReader';

const ACCENT = '#DC143C';

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function OpenSource({ url }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label="فتح في المتصفح"
      className="w-9 h-9 rounded-full bg-white/[0.07] flex items-center justify-center text-white/70 flex-shrink-0">
      <ExternalLink size={15} />
    </a>
  );
}

function StageShell({ children, title, subtitle, onClose, onBack, currentUrl, extra }) {
  return (
    <div className="fixed inset-0 z-[175] flex flex-col bg-black" dir="rtl">
      <div className="flex items-center gap-2 px-3 py-2.5 bg-[#0d0d0f]/95 border-b border-white/[0.07] flex-shrink-0"
        style={{ paddingTop: 'var(--safe-top)' }}>
        {onBack ? (
          <button onClick={onBack} aria-label="رجوع" className="w-9 h-9 rounded-full bg-white/[0.07] flex items-center justify-center text-white flex-shrink-0">
            <ChevronLeft size={18} />
          </button>
        ) : (
          <button onClick={onClose} aria-label="إغلاق" className="w-9 h-9 rounded-full bg-white/[0.07] flex items-center justify-center text-white flex-shrink-0">
            <X size={18} />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-white text-sm font-black truncate flex items-center gap-1.5">
            {title}
            <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold" style={{ background: `${ACCENT}22`, color: '#ff7180' }}>ذكي</span>
          </p>
          <p className="text-white/40 text-[10px] truncate">{subtitle}</p>
        </div>
        {extra}
        {onBack && onClose && (
          <button onClick={onClose} aria-label="إغلاق" className="w-9 h-9 rounded-full bg-white/[0.07] flex items-center justify-center text-white flex-shrink-0">
            <X size={18} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function SmartVideo({ media, onClose, onBack, title, currentUrl, onProgress, onComplete }) {
  const ref = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const el = ref.current;
    if (!el || media.kind !== 'video') return undefined;
    let completed = false;
    let lastSaved = 0;
    const finish = () => {
      if (completed) return;
      completed = true;
      onComplete?.();
    };
    const onTime = () => {
      const d = el.duration;
      if (!d || !Number.isFinite(d)) return;
      const now = Date.now();
      if (now - lastSaved >= 5000) { lastSaved = now; onProgress?.(el.currentTime, d); }
      // The last ~90 seconds of a normal episode are its ending/credits.
      if (el.currentTime / d >= 0.92 || (d > 300 && el.currentTime >= d - 90)) finish();
    };
    const onEnded = () => finish();
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);
    let hls;
    let cancelled = false;
    if (/\.m3u8(\?|$)/i.test(media.url) && !el.canPlayType('application/vnd.apple.mpegurl')) {
      loadHls().then((Hls) => {
        if (cancelled) return;
        if (Hls.isSupported()) {
          hls = new Hls({ enableWorker: true });
          hls.loadSource(media.url);
          hls.attachMedia(el);
          hls.on(Hls.Events.ERROR, (_e, data) => { if (data?.fatal) setError('تعذّر تشغيل هذا الرابط داخل التطبيق.'); });
        } else {
          setError('المتصفح لا يدعم هذا النوع من البث.');
        }
      }).catch(() => { if (!cancelled) setError('تعذّر تشغيل هذا الرابط داخل التطبيق.'); });
    }
    return () => {
      cancelled = true;
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
      hls?.destroy();
    };
  }, [media, onProgress, onComplete]);

  return (
    <StageShell title={title} subtitle="المشغل داخل My Zord — بدون واجهة الموقع" onClose={onClose} onBack={onBack} currentUrl={currentUrl} extra={<OpenSource url={currentUrl} />}>
      <div className="flex-1 flex items-center justify-center bg-black p-2">
        {error ? (
          <div className="text-center px-6">
            <TriangleAlert size={26} className="mx-auto mb-2 text-amber-400" />
            <p className="text-sm text-white/80">{error}</p>
            <p className="text-[10px] text-white/35 mt-3">يمكنك تجربة إعادة المحاولة أو اختيار حلقة أخرى.</p>
          </div>
        ) : (
          <video ref={ref} src={media.kind === 'video' ? media.url : undefined} controls autoPlay playsInline
            className="w-full max-h-full rounded-xl bg-black" onError={() => setError('تعذّر تشغيل هذا الرابط داخل التطبيق.')} />
        )}
      </div>
    </StageShell>
  );
}

const PLAYER_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-presentation';

// Source players reject an iframe that is sandboxed from the first byte, but
// they can still navigate the top window on a later tap. Load normally, then
// lock the frame once its document is ready.
function PlayerFrame({ src, title, className, style }) {
  const [locked, setLocked] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    setLoaded(false);
    setTimedOut(false);
    const timer = setTimeout(() => setTimedOut(true), 8000);
    return () => clearTimeout(timer);
  }, [src]);
  return (
    <div className={`relative ${className || ''}`} style={style}>
      <iframe
        key={src}
        src={src}
        title={title}
        allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
        referrerPolicy="no-referrer"
        sandbox={locked ? PLAYER_SANDBOX : undefined}
        onLoad={() => { setLocked(true); setLoaded(true); }}
        className="w-full h-full"
      />
      {!loaded && !timedOut && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black text-white/60 pointer-events-none">
          <Loader2 size={24} className="animate-spin" style={{ color: ACCENT }} />
          <p className="text-xs">جاري تشغيل المشغل…</p>
        </div>
      )}
      {!loaded && timedOut && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black px-6 text-center text-white/70">
          <p className="text-sm font-bold text-white">تعذّر تشغيل المشغل هنا</p>
          <a href={src} target="_blank" rel="noreferrer" className="h-10 px-4 rounded-xl text-xs font-black text-white inline-flex items-center gap-2" style={{ background: ACCENT }}>
            <ExternalLink size={14} /> فتح في المتصفح
          </a>
        </div>
      )}
    </div>
  );
}

// A source player can call top.location on a tap. The app owns the top
// window, so keep the browser's native leave guard active while it is open;
// this prevents the source page from replacing My Zord.
function useSourceNavigationGuard() {
  useEffect(() => {
    const guard = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, []);
}

function SmartEmbed({ media, onClose, onBack, title, currentUrl }) {
  useSourceNavigationGuard();
  return (
    <StageShell title={title} subtitle="المشغل — بدون بقية الموقع" onClose={onClose} onBack={onBack} currentUrl={currentUrl} extra={<OpenSource url={currentUrl} />}>
      <div className="flex-1 bg-black min-h-0">
        <PlayerFrame key={media.url} src={media.url} title={title} className="w-full h-full bg-black" />
      </div>
    </StageShell>
  );
}

function SmartExternal({ media, onClose, onBack, title, target }) {
  return (
    <StageShell title={title} subtitle="تعذّر التشغيل داخل التطبيق" onClose={onClose} onBack={onBack} currentUrl={media.pageUrl || media.url} extra={<OpenSource url={media.url} />}>
      <div className="flex-1 flex items-center justify-center bg-black px-6">
        <div className="max-w-sm text-center">
          <ExternalLink size={28} className="mx-auto mb-3 text-white/50" />
          <p className="text-sm font-bold text-white">تعذّر فتح هذه الحلقة داخل التطبيق.</p>
          <p className="text-[11px] text-white/40 mt-2 leading-relaxed">
            {target != null ? `الرابط مثبّت على الحلقة ${target} فقط. ` : ''}افتحها في المتصفح، ثم ارجع إلى My Zord. بقية الحلقات تعمل داخل التطبيق.
          </p>
          <a href={media.url} target="_blank" rel="noreferrer"
            className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-black text-white"
            style={{ background: ACCENT }}>
            <ExternalLink size={14} /> فتح في المتصفح
          </a>
        </div>
      </div>
    </StageShell>
  );
}

// A few sites build their player after a POST we cannot replay cross-origin.
// Their episode page is still embeddable, so a focus viewport shifts the frame
// until only the player area is visible; the arrows fine-tune the crop.
const FOCUS_HOST = /(^|\.)(anime4up\.(com|bond)|animee4up\.(com|bond)|9anime\.[a-z.]+|[a-z0-9-]+\.sy462wn\.shop)$/i;

function SmartFocus({ media, onClose, onBack, title, currentUrl }) {
  useSourceNavigationGuard();
  const [offset, setOffset] = useState(() => Math.max(0, Number(media?.focusOffset) || 0));
  const move = (d) => setOffset((v) => {
    const next = Math.max(0, Math.min(1400, v + d));
    try { localStorage.setItem('zord_focus_offset', String(next)); } catch { /* ignore */ }
    return next;
  });
  return (
    <StageShell title={title} subtitle="عرض مركّز على المشغل — حرّك الإطار إذا لزم" onClose={onClose} onBack={onBack} currentUrl={currentUrl} extra={<OpenSource url={currentUrl} />}>
      <div className="flex-1 relative min-h-0 overflow-hidden bg-black">
        <PlayerFrame key={media.url} src={media.url} title={title}
          className="absolute top-0 right-0 w-full border-0 bg-black"
          style={{ height: `calc(100dvh + ${offset}px)`, transform: `translateY(-${offset}px)` }} />
      </div>
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-black/75 border border-white/15 px-2 py-1.5 backdrop-blur"
        dir="ltr">
        <button onClick={() => move(-50)} className="w-8 h-8 rounded-full bg-white/10 text-white text-xs font-black" aria-label="أعلى">↑</button>
        <button onClick={() => move(50)} className="w-8 h-8 rounded-full bg-white/10 text-white text-xs font-black" aria-label="أسفل">↓</button>
        <button onClick={() => move(-offset)} className="h-8 px-2 rounded-full bg-white/10 text-white/70 text-[10px] font-bold">ضبط</button>
      </div>
    </StageShell>
  );
}

const canFocus = (url) => {
  try { return FOCUS_HOST.test(new URL(url).hostname); } catch { return false; }
};

// Prefer the source site's own player over My Zord's <video> player. A page
// that yielded a direct video is still the episode page; when that page is one
// of the sites whose player we can crop reliably, use it instead of the native
// player. External-only sources get the explicit open-in-browser panel.
function sourcePlayerMedia(media, source) {
  if (!media || media.kind !== 'video') return media;
  const pageUrl = media.pageUrl || '';
  if (!pageUrl || pageUrl === media.url) return media;
  if (canFocus(pageUrl)) {
    return { kind: 'focus', url: pageUrl, pageUrl, focusOffset: source?.focusOffset || 0 };
  }
  return { kind: 'external', url: pageUrl, pageUrl };
}

export default function SmartSource({ open, source, sources = [], auto = false, target, chapterUrl = '', chapters: initialChapters = [], kind = 'manga', title = '', titles = [], preferLang = 'ar', malId = '', imageUrl = '', episodeDuration = 0, onClose, onFallback, onComplete }) {
  const [step, setStep] = useState('search');       // search | works | chapters | media
  const [activeSource, setActiveSource] = useState(source || null);
  const [autoStatus, setAutoStatus] = useState('');
  const [autoLoading, setAutoLoading] = useState(false);
  const [autoError, setAutoError] = useState('');
  const [works, setWorks] = useState([]);
  const [chapters, setChapters] = useState(initialChapters);
  const [moreUrl, setMoreUrl] = useState('');
  const [chapterIndex, setChapterIndex] = useState(-1);
  const [media, setMedia] = useState(null);
  const [reader, setReader] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [chQuery, setChQuery] = useState('');
  const [chShown, setChShown] = useState(120);
  const alive = useRef(true);
  const runId = useRef(0);
  const resolveAutoRef = useRef(null);
  const stepRef = useRef(step);
  const chaptersRef = useRef(chapters);
  const onCloseRef = useRef(onClose);
  stepRef.current = step;
  chaptersRef.current = chapters;
  onCloseRef.current = onClose;

  const isManga = kind !== 'anime';
  const searchUrl = useMemo(() => (activeSource ? activeSource.url(title) : ''), [activeSource, title]);
  const sourceList = useMemo(() => (sources.length ? sources : (source ? [source] : [])), [sources, source]);
  const sourceKey = sourceList.map((item) => item.key).join(',');
  const shownMedia = useMemo(() => sourcePlayerMedia(media, activeSource), [media, activeSource]);

  const markComplete = useCallback((number) => {
    const n = number ?? target;
    if (n == null || n === '') return;
    onComplete?.(isManga ? 'manga' : 'anime', n);
  }, [isManga, onComplete, target]);

  const saveMangaProgress = useCallback((page, total, chapter) => {
    if (!malId) return;
    const number = chapter?.number ?? chapters[chapterIndex]?.number ?? target;
    saveContinue({ type: 'manga', malId: String(malId), title, imageUrl, unit: 'chapter', number, page, pages: total });
  }, [malId, title, imageUrl, chapters, chapterIndex, target]);

  // A source that plays inside an iframe cannot report video progress, but the
  // work should still appear in «تابع» as soon as it is opened.
  useEffect(() => {
    if (!open || target == null || target === '') return;
    if (isManga) {
      ensureContinue({ type: 'manga', malId: String(malId), title, imageUrl, unit: 'chapter', number: target, page: 0, pages: 1 });
    } else {
      ensureContinue({ type: 'anime', malId: String(malId), title, imageUrl, unit: 'episode', number: target, time: 0, duration: episodeDuration || 0 });
    }
  }, [open, target, isManga, malId, title, imageUrl, episodeDuration]);

  const saveEpisodeProgress = useCallback((time, duration) => {
    if (!malId) return;
    saveContinue({
      type: 'anime', malId: String(malId), title, imageUrl, unit: 'episode',
      number: target ?? 1, time: Math.max(0, Math.floor(time)), duration: Math.max(0, Math.floor(duration)),
    });
  }, [malId, title, imageUrl, target]);

  const run = useCallback(async (fn) => {
    const id = ++runId.current;
    setLoading(true);
    setError('');
    try {
      const result = await fn();
      if (alive.current && id === runId.current) return result;
    } catch (e) {
      if (alive.current && id === runId.current) setError(e?.message || 'تعذّر جلب الصفحة.');
    } finally {
      if (alive.current && id === runId.current) setLoading(false);
    }
    return null;
  }, []);

  const resolveSearch = useCallback(async (src = activeSource) => {
    if (!src) return;
    const lookupUrl = src.url(title);
    const found = await run(async () => {
      const read = async (url) => {
        const html = await smartPage(url);
        return { html, list: findWorkLinks(html, url, title) };
      };

      let { html, list } = await read(lookupUrl);

      // A domain move / portal page: follow the link to the real site.
      if (!list.length) {
        const entry = findSiteEntry(html, lookupUrl);
        if (entry) {
          const target = new URL(entry);
          target.pathname = '/';
          target.search = `?s=${encodeURIComponent(title)}`;
          ({ list } = await read(target.href));
          if (list.length) return list;
          ({ html } = await read(target.href));
        }
      }

      // Last resort: use the site's own search form.
      if (!list.length) {
        const origin = new URL(lookupUrl).origin;
        for (const home of [origin, `${origin}/`]) {
          try {
            const homePage = await smartPage(home);
            const entry = findSiteEntry(homePage, home);
            const base = entry || home;
            const formUrl = findSearchFormUrl(homePage, base, title)
              || (entry ? findSearchFormUrl(await smartPage(entry), entry, title) : '');
            if (formUrl) {
              ({ list } = await read(formUrl));
              if (list.length) return list;
            }
          } catch { /* try next */ }
        }
      }

      if (!list.length) throw new Error('لم أجد هذا العمل في نتائج الموقع. جرّب لصق رابط العمل أو الفصل مباشرة.');
      return list;
    });
    if (!found) return;
    const visible = found.filter((work) => !isBlocked(work));
    if (!visible.length) throw new Error('لا توجد نتائج متاحة لهذا البحث.');
    setWorks(visible);
    setStep('works');
    if (visible.length === 1 && visible[0].score >= 0.8) openWork(visible[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, activeSource, title]);

  const openWork = useCallback(async (work) => {
    const result = await run(async () => {
      const html = await smartPage(work.url, activeSource?.workPageOpts || {});
      let list = findChapters(html, work.url, kind);
      // Some manga sites render only the first ~20 chapters and link to a
      // full list. Read that page too so the whole work is available.
      const allUrl = findAllChaptersUrl(html, work.url);
      if (allUrl && list.length < 80) {
        try {
          const allHtml = await smartPage(allUrl);
          const all = findChapters(allHtml, allUrl, kind);
          if (all.length > list.length) list = all;
        } catch { /* keep the first page list */ }
      }
      if (list.length) return { chapters: list, moreUrl: findNextPage(html, work.url) };
      const found = extractMedia(html, work.url, kind);
      if (found.kind === 'none' && kind === 'anime' && canFocus(work.url)) return { media: { kind: 'focus', url: work.url, pageUrl: work.url }, work };
      return { media: found, work };
    });
    if (!result) return;
    if (result.chapters) {
      setChapters(result.chapters);
      setMoreUrl(result.moreUrl || '');
      setChShown(120);
      setStep('chapters');
    } else {
      setMedia(result.media);
      setStep('media');
    }
  }, [kind, run]);

  const loadMoreChapters = useCallback(async () => {
    if (!moreUrl) return;
    const result = await run(async () => {
      const html = await smartPage(moreUrl);
      return { list: findChapters(html, moreUrl, kind), next: findNextPage(html, moreUrl) };
    });
    if (!result) return;
    setChapters((prev) => {
      const seen = new Set(prev.map((c) => c.url));
      return [...prev, ...result.list.filter((c) => !seen.has(c.url))]
        .sort((a, b) => (b.number ?? -1) - (a.number ?? -1));
    });
    setMoreUrl(result.next);
  }, [kind, moreUrl, run]);

  const loadChapter = useCallback(async (chapter, index, sourceOverride = null, fallback = false) => {
    const currentSource = sourceOverride || activeSource;
    const result = await run(async () => {
      const html = await smartPage(chapter.url, currentSource?.chapterPageOpts || {});
      const found = extractMedia(html, chapter.url, kind);
      if (found.kind === 'none') {
        if (currentSource?.external) return { kind: 'external', url: chapter.url, pageUrl: chapter.url };
        if (kind === 'anime' && canFocus(chapter.url)) return { kind: 'focus', url: chapter.url, pageUrl: chapter.url };
        throw new Error(mediaError(kind));
      }
      return { ...found, pageUrl: chapter.url };
    });
    if (!result) {
      if (fallback) resolveAutoRef.current?.();
      return;
    }
    const listIndex = index >= 0 ? index : chapters.findIndex((item) => item.url === chapter.url);
    setChapterIndex(listIndex);
    setMedia(result);
    setStep('media');
    if (result.kind === 'pages') {
      setReader({ pages: result.pages, chapter, index: listIndex });
    }
  }, [activeSource, chapters, kind, run]);

  const loadManual = useCallback(async () => {
    const url = manual.trim();
    if (!/^https?:\/\//i.test(url)) { setError('الصق رابطاً كاملاً يبدأ بـ https://'); return; }
    const result = await run(async () => {
      const html = await smartPage(url);
      const found = extractMedia(html, url, kind);
      if (found.kind === 'none') {
        const list = findChapters(html, url, kind);
        if (list.length) return { chapters: list, url };
        if (activeSource?.external) return { media: { kind: 'external', url, pageUrl: url }, url };
        if (kind === 'anime' && canFocus(url)) return { media: { kind: 'focus', url, pageUrl: url }, url };
        throw new Error(mediaError(kind));
      }
      return { media: { ...found, pageUrl: url }, url };
    });
    if (!result) return;
    if (result.chapters) {
      setChapters(result.chapters);
      setMoreUrl(result.moreUrl || '');
      setChShown(120);
      setStep('chapters');
    } else {
      setMedia(result.media);
      setStep('media');
      if (result.media.kind === 'pages') setReader({ pages: result.media.pages, chapter: { url: result.url, label: title }, index: -1 });
    }
  }, [activeSource, kind, manual, run, title]);

  const resolveAuto = useCallback(async () => {
    if (!sourceList.length) return;
    setAutoLoading(true);
    setAutoError('');
    setError('');
    setReader(null);
    setMedia(null);
    setStep('search');
    setAutoStatus('جاري تجهيز الحلقة/الفصل…');
    try {
      const result = await resolveAutoSource({
        sources: sourceList,
        title,
        titles,
        kind,
        target,
        preferLang,
        onStatus: (message) => { if (alive.current) setAutoStatus(message); },
      });
      if (!alive.current) return;
      if (!result) {
        setAutoError('لم نجد نسخة قابلة للفتح الآن. أعد المحاولة بعد قليل.');
        return;
      }
      setActiveSource(result.source);
      setWorks([result.work]);
      setChapters(result.chapters || []);
      const idx = Math.max(0, (result.chapters || []).findIndex((item) => item.url === result.chapter.url));
      setChapterIndex(idx);
      setMedia(result.media);
      setStep('media');
      if (result.media.kind === 'pages') {
        setReader({ pages: result.media.pages, chapter: result.chapter, index: idx });
      }
    } catch (e) {
      if (alive.current) setAutoError(e?.message || 'تعذّر تجهيز المصدر تلقائياً.');
    } finally {
      if (alive.current) setAutoLoading(false);
    }
  }, [sourceList, title, titles, kind, target, preferLang]);
  resolveAutoRef.current = resolveAuto;

  // Keep the in-app source stage on top of the browser history. Without this,
  // Android back (or a swipe) popped the detail route and closed the episode
  // whenever the player/reader was open.
  useEffect(() => {
    if (!open) return undefined;
    const pushMarker = () => {
      try { window.history.pushState({ ...(window.history.state || {}), zordSource: true }, ''); } catch { /* ignore */ }
    };
    pushMarker();
    const onPop = () => {
      if (!alive.current) return;
      pushMarker();
      if (stepRef.current === 'media') {
        setMedia(null);
        setReader(null);
        setStep(chaptersRef.current.length ? 'chapters' : 'works');
      } else if (stepRef.current === 'chapters') {
        setStep('works');
      } else if (stepRef.current === 'works') {
        setStep('search');
      } else {
        onCloseRef.current?.();
      }
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      try {
        if (window.history.state?.zordSource) {
          const { zordSource, ...state } = window.history.state;
          window.history.replaceState(state, '');
        }
      } catch { /* ignore */ }
    };
  }, [open]);

  // Embedded players are cross-origin, so exact playback time is unavailable.
  // Track visible watch time against the episode duration and complete near the
  // ending window instead of leaving these episodes permanently unmarked.
  useEffect(() => {
    if (!open || step !== 'media' || !isManga) return undefined;
    if (!['embed', 'focus'].includes(shownMedia?.kind)) return undefined;
    const duration = Math.max(60, Number(episodeDuration) || 24 * 60);
    let watchedMs = 0;
    let last = Date.now();
    let done = false;
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState !== 'hidden') watchedMs += now - last;
      last = now;
      const elapsed = watchedMs / 1000;
      saveEpisodeProgress(elapsed, duration);
      if (!done && elapsed >= duration * 0.92) { done = true; markComplete(target); }
    };
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, [open, step, isManga, shownMedia?.kind, episodeDuration, saveEpisodeProgress, markComplete, target]);

  useEffect(() => {
    alive.current = true;
    if (!open || !sourceList.length) return undefined;
    setStep('search'); setWorks([]); setChapters(initialChapters); setMoreUrl(''); setChapterIndex(-1);
    setMedia(null); setReader(null); setError(''); setManual(''); setShowManual(false);
    setAutoError(''); setAutoStatus('');
    if (auto) {
      setActiveSource(sourceList[0]);
      if (chapterUrl) {
        loadChapter({ url: chapterUrl, label: title, number: target }, -1, sourceList[0], true);
      } else {
        resolveAuto();
      }
    } else {
      setActiveSource(source);
      resolveSearch(source);
    }
    return () => { alive.current = false; runId.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sourceKey, title, kind, auto, target, chapterUrl, preferLang]);


  useEffect(() => { if (!open) { setReader(null); setMedia(null); } }, [open]);

  if (!open || !sourceList.length) return null;

  if (reader) {
    const list = chapters.length ? chapters : [reader.chapter];
    const idx = reader.index >= 0 ? reader.index : 0;
    return (
      <MangaReader
        pages={reader.pages}
        genres={[]}
        chapterNumber={reader.chapter?.number ?? ''}
        currentChapter={idx + 1}
        activeChapterIndex={idx + 1}
        chapters={list.map((c, i) => ({ key: i, number: c.number ?? '', title: c.label }))}
        onSelectChapter={(i) => loadChapter(list[i], i)}
        onNextChapter={idx + 1 < list.length ? () => loadChapter(list[idx + 1], idx + 1) : undefined}
        onPrevChapter={idx > 0 ? () => loadChapter(list[idx - 1], idx - 1) : undefined}
        onClose={() => { setReader(null); setStep('chapters'); }}
        onPageChange={(pg, total) => saveMangaProgress(pg, total, reader.chapter)}
        onComplete={() => markComplete(reader.chapter?.number ?? chapters[chapterIndex]?.number ?? target)}
        attribution={null}
      />
    );
  }

  const back = () => {
    if (step === 'media') { setMedia(null); setStep(chapters.length ? 'chapters' : 'works'); return; }
    if (step === 'chapters') { setStep('works'); return; }
    if (step === 'works') { setStep('search'); }
  };

  const targetLabel = target != null ? `${isManga ? 'الفصل' : 'الحلقة'} ${target}` : '';
  const headerTitle = auto ? (title || 'فتح تلقائي') : step === 'works' ? 'اختر العمل'
    : step === 'chapters' ? `اختر ${isManga ? 'الفصل' : 'الحلقة'}`
      : step === 'media' ? `${targetLabel ? `${targetLabel} • ` : ''}${title || ''}` : 'فتح ذكي';

  const subtitle = autoLoading ? autoStatus : loading ? 'جارٍ تجهيز الجزء المطلوب فقط…'
    : step === 'works' ? 'نتائج البحث'
      : step === 'chapters' ? `${chapters.length} ${isManga ? 'فصل' : 'حلقة'}`
        : step === 'media' ? `${targetLabel ? `${targetLabel} مثبّتة • ` : ''}${shownMedia?.kind === 'pages' ? 'قارئ My Zord' : shownMedia?.kind === 'external' ? 'المشغل الأصلي' : shownMedia?.kind === 'focus' ? 'المشغل' : 'مشغل My Zord'}`
          : 'نعرض المشغل أو القارئ فقط';

  const mediaTitle = target != null ? `${title || ''} • ${isManga ? 'الفصل' : 'الحلقة'} ${target}` : (title || '');
  if (step === 'media' && shownMedia) {
    if (shownMedia.kind === 'pages') {
      return (
        <MangaReader pages={shownMedia.pages} genres={[]} chapterNumber={chapters[chapterIndex]?.number ?? ''}
          currentChapter={chapterIndex + 1} chapters={chapters.map((c, i) => ({ key: i, number: c.number ?? '', title: c.label }))}
          onSelectChapter={(i) => loadChapter(chapters[i], i)}
          onNextChapter={chapterIndex + 1 < chapters.length ? () => loadChapter(chapters[chapterIndex + 1], chapterIndex + 1) : undefined}
          onPrevChapter={chapterIndex > 0 ? () => loadChapter(chapters[chapterIndex - 1], chapterIndex - 1) : undefined}
          onClose={() => { setMedia(null); setStep('chapters'); }}
          onPageChange={(pg, total) => saveMangaProgress(pg, total, chapters[chapterIndex])}
          onComplete={() => markComplete(chapters[chapterIndex]?.number ?? target)}
          attribution={null} />
      );
    }
    if (shownMedia.kind === 'embed') {
      return <SmartEmbed media={shownMedia} title={mediaTitle} currentUrl={media.pageUrl || chapters[chapterIndex]?.url || searchUrl} onBack={back} onClose={onClose} />;
    }
    if (shownMedia.kind === 'focus') {
      return <SmartFocus media={shownMedia} title={mediaTitle} currentUrl={media.pageUrl || media.url} onBack={back} onClose={onClose} />;
    }
    if (shownMedia.kind === 'external') {
      return <SmartExternal media={shownMedia} title={mediaTitle} target={target} onBack={back} onClose={onClose} />;
    }
    return <SmartVideo media={shownMedia} title={mediaTitle} currentUrl={media.pageUrl || chapters[chapterIndex]?.url || searchUrl} onBack={back} onClose={onClose}
      onProgress={saveEpisodeProgress} onComplete={() => markComplete(target)} />;
  }

  const filtered = chapters.filter((c) => !chQuery || `${c.label} ${c.number ?? ''}`.toLowerCase().includes(chQuery.toLowerCase()));
  const visible = filtered.slice(0, chShown);

  return (
    <StageShell title={headerTitle} subtitle={subtitle} onClose={onClose} onBack={step === 'search' ? null : back}
      currentUrl={step === 'works' ? searchUrl : undefined}
      extra={<button onClick={() => setShowManual(v => !v)} aria-label="لصق رابط" className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${showManual ? 'text-white' : 'bg-white/[0.07] text-white/70'}`} style={showManual ? { background: `${ACCENT}33` } : undefined}><Link2 size={16} /></button>}>
      {showManual && (
        <div className="px-3 py-2 border-b border-white/[0.07] bg-[#111114] flex gap-1.5">
          <input value={manual} onChange={(e) => setManual(e.target.value)} dir="ltr" placeholder="https://… رابط الحلقة أو الفصل"
            className="flex-1 h-9 rounded-lg bg-white/[0.06] border border-white/10 px-3 text-[11px] text-white placeholder:text-white/25 outline-none focus:border-white/25" />
          <button onClick={loadManual} disabled={loading} className="h-9 px-3 rounded-lg text-[11px] font-black text-white disabled:opacity-40" style={{ background: ACCENT }}>استخراج</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto min-h-0 p-3">
        {(loading || autoLoading) && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-white/55">
            <Loader2 size={24} className="animate-spin" style={{ color: ACCENT }} />
            <p className="text-xs">{autoLoading ? autoStatus : `نقرأ الصفحة ونستخرج ${isManga ? 'صفحات الفصل' : 'المشغل'}…`}</p>
            <p className="text-[10px] text-white/25">نبحث عن أفضل نسخة تلقائياً</p>
          </div>
        )}

        {!loading && !autoLoading && (error || autoError) && (
          <div className="max-w-sm mx-auto mt-10 rounded-2xl border border-white/10 bg-[#151518] p-5 text-center">
            <TriangleAlert size={24} className="mx-auto mb-2 text-amber-400" />
            <p className="text-sm font-bold text-white mb-1">تعذّر فتح هذا الجزء</p>
            <p className="text-[11px] leading-relaxed text-white/50">{autoError || error}</p>
            <div className="flex flex-wrap justify-center gap-1.5 mt-4">
              <button onClick={() => (auto ? resolveAuto() : resolveSearch(activeSource))} className="h-9 px-3 rounded-lg bg-white/10 text-white text-[11px] font-bold flex items-center gap-1"><RefreshCw size={13} /> إعادة المحاولة</button>
              <button onClick={() => setShowManual(true)} className="h-9 px-3 rounded-lg bg-white/10 text-white text-[11px] font-bold flex items-center gap-1"><Link2 size={13} /> لصق رابط</button>
            </div>
          </div>
        )}

        {!loading && !error && step === 'works' && (
          <div className="space-y-2">
            <p className="text-[10px] text-white/40 px-1 mb-1 flex items-center gap-1"><Sparkles size={11} /> اختر العمل المطابق، ثم سنعرض فصوله فقط.</p>
            {works.map((w) => (
              <button key={w.url} onClick={() => openWork(w)} className="w-full flex items-center gap-3 rounded-xl bg-white/[0.04] border border-white/[0.07] p-2.5 text-right active:scale-[0.99] transition-transform">
                {w.image ? <img decoding="async" src={w.image} alt="" className="w-11 h-14 rounded-lg object-cover bg-white/10 flex-shrink-0" /> : <div className="w-11 h-14 rounded-lg bg-white/[0.07] flex items-center justify-center flex-shrink-0"><BookOpen size={17} className="text-white/30" /></div>}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white line-clamp-2">{w.title}</p>
                  <p className="text-[10px] text-white/35 mt-0.5">{hostOf(w.url)}</p>
                </div>
                <ChevronLeft size={16} className="text-white/30 flex-shrink-0" />
              </button>
            ))}
          </div>
        )}

        {!loading && !error && step === 'chapters' && (
          <div>
            <div className="relative mb-2">
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30" />
              <input value={chQuery} onChange={(e) => { setChQuery(e.target.value); setChShown(120); }} placeholder={isManga ? 'ابحث عن فصل…' : 'ابحث عن حلقة…'}
                className="w-full h-10 rounded-xl bg-white/[0.05] border border-white/10 pr-9 pl-3 text-xs text-white placeholder:text-white/25 outline-none focus:border-white/25" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {visible.map((c, i) => (
                <button key={c.url} onClick={() => loadChapter(c, chapters.indexOf(c))}
                  className={`h-10 rounded-lg px-2 text-[11px] font-bold border text-right truncate ${chapters[chapterIndex]?.url === c.url ? 'border-white/30 text-white bg-white/10' : 'border-white/[0.07] bg-white/[0.035] text-white/70'}`}>
                  {c.label}
                </button>
              ))}
            </div>
            {filtered.length > visible.length && (
              <button onClick={() => setChShown(n => n + 150)} className="w-full h-10 mt-2 rounded-xl bg-white/[0.06] text-[11px] font-bold text-white/70">عرض المزيد ({filtered.length - visible.length})</button>
            )}
            {moreUrl && (
              <button onClick={loadMoreChapters} disabled={loading} className="w-full h-10 mt-2 rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-bold text-white/65 disabled:opacity-40">
                تحميل المزيد من {isManga ? 'الفصول' : 'الحلقات'}
              </button>
            )}
            {!filtered.length && <p className="text-center text-xs text-white/35 py-10">لا يوجد فصل مطابق.</p>}
          </div>
        )}

        {!loading && !autoLoading && !error && !autoError && !auto && step === 'search' && (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ background: `${ACCENT}22` }}>
              <Film size={24} style={{ color: ACCENT }} />
            </div>
            <p className="text-sm font-black text-white mb-1">فتح {title || 'العمل'} بذكاء</p>
            <p className="text-[11px] leading-relaxed text-white/45">سنبحث عن العمل، ثم نعرض لك الحلقات أو الفصول، ونشغّل الجزء المطلوب داخل مشغل أو قارئ My Zord فقط.</p>
            <button onClick={() => resolveSearch()} className="mt-4 h-10 px-5 rounded-xl text-xs font-black text-white" style={{ background: ACCENT }}>ابدأ</button>
          </div>
        )}
      </div>
    </StageShell>
  );
}
