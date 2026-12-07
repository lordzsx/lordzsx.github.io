/**
 * MangaReader — full-screen chapter reader.
 *  - Two modes: vertical (webtoon scroll) and paged (one page at a time)
 *  - Right-to-left page order for manga (toggle), remembered on this device
 *  - Preloads the next 3 pages so turning pages never waits
 *  - Previous / next chapter, page counter, tap zones, keyboard arrows
 *  - Source + scanlation-group credit (MangaDex) or the local file name
 */
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight, Rows3, BookOpen, ArrowLeftRight, Loader2, AlertCircle, RefreshCw, Settings2 } from 'lucide-react';

const pref = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* ignore */ } };
const readerBg = () => pref('zord_manga_bg', '#000000');

function Shell({ children, background, ...props }) {
  return <div {...props} className="fixed inset-0 z-[150] flex flex-col select-none" style={{ background }} dir="rtl">{children}</div>;
}

// If a MangaDex page can't load directly, retry it once through our image relay.
const IMG_RELAY = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mdx-img?u=`;
const canRelay = (src) => /^https:\/\/([a-z0-9-]+\.)*(mangadex\.network|uploads\.mangadex\.org)\//.test(src || '');

function PageImg({ src, alt, className, eager }) {
  const [cur, setCur] = useState(src);
  const [state, setState] = useState('loading'); // loading | ok | failed
  useEffect(() => { setCur(src); setState('loading'); }, [src]);
  return (
    <div className="relative w-full" style={state === 'ok' ? undefined : { minHeight: '55vh' }}>
      <img src={cur} alt={alt} className={className} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
        onLoad={() => setState('ok')}
        onError={() => {
          if (cur === src && canRelay(src)) setCur(IMG_RELAY + encodeURIComponent(src));
          else setState('failed');
        }} />
      {state !== 'ok' && (
        <div className="absolute inset-0 flex items-center justify-center text-white/30 text-xs pointer-events-none">
          {state === 'failed' ? 'تعذّر تحميل هذه الصفحة' : <span className="w-6 h-6 rounded-full border-2 border-white/20 border-t-white/70 animate-spin" />}
        </div>
      )}
    </div>
  );
}

export default function MangaReader({
  pages = [],
  loading = false,
  error = null,
  chapterTitle = '',
  currentChapter,
  totalChapters,
  attribution = null,        // { source: 'MangaDex', group, lang, url } or { source: 'ملف محلي', name }
  initialPage = 0,
  onPageChange,
  onClose,
  onNextChapter,
  onPrevChapter,
  onRetry,
}) {
  const [mode, setMode] = useState(() => pref('zord_reader_mode', 'vertical'));
  const [rtl, setRtl] = useState(() => pref('zord_reader_rtl', 'true') === 'true');
  const [page, setPage] = useState(0);
  const [ui, setUi] = useState(true);
  const [panel, setPanel] = useState(false);
  const [pageWidth, setPageWidth] = useState(() => pref('zord_manga_width', '100'));
  const [gap, setGap] = useState(() => pref('zord_manga_gap', '0'));
  const [brightness, setBrightness] = useState(() => pref('zord_manga_brightness', '100'));
  const [keepAwake, setKeepAwake] = useState(() => pref('zord_manga_wake', 'false') === 'true');
  const [background, setBackground] = useState(readerBg);
  const [hideDelay, setHideDelay] = useState(() => pref('zord_reader_hide_delay', '0'));
  const [preloadCount, setPreloadCount] = useState(() => pref('zord_reader_preload', '3'));
  const wakeRef = useRef(null);
  const hideTimerRef = useRef(null);
  const scrollRef = useRef(null);
  const pageRefs = useRef([]);

  // Start on the saved page when a chapter loads
  useEffect(() => {
    if (!pages.length) return;
    const start = Math.min(Math.max(initialPage || 0, 0), pages.length - 1);
    setPage(start);
    if (mode === 'vertical') requestAnimationFrame(() => pageRefs.current[start]?.scrollIntoView({ block: 'start' }));
    else scrollRef.current?.scrollTo?.(0, 0);
  }, [pages]); // eslint-disable-line react-hooks/exhaustive-deps

  // Report progress
  useEffect(() => { if (pages.length) onPageChange?.(page, pages.length); }, [page, pages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Preload nearby pages to make page turns feel immediate.
  useEffect(() => {
    const keep = [];
    const ahead = Number(preloadCount);
    for (let i = page - 1; i <= page + ahead; i++) {
      if (i < 0 || i >= pages.length) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = pages[i];
      keep.push(img);
    }
    return () => { keep.length = 0; };
  }, [page, pages, preloadCount]);

  // Vertical mode: track the page in view
  useEffect(() => {
    if (mode !== 'vertical' || !pages.length) return;
    const ob = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) setPage(Number(e.target.getAttribute('data-idx')));
      });
    }, { root: scrollRef.current, threshold: 0.5 });
    pageRefs.current.forEach(el => el && ob.observe(el));
    return () => ob.disconnect();
  }, [mode, pages]);

  // Hide the app's bottom bar while reading
  useEffect(() => {
    const nav = document.getElementById('zord-layout-nav');
    if (nav) nav.style.display = 'none';
    document.body.style.overflow = 'hidden';
    return () => { if (nav) nav.style.display = ''; document.body.style.overflow = ''; };
  }, []);

  const next = useCallback(() => {
    if (page < pages.length - 1) setPage(p => p + 1);
    else onNextChapter?.();
  }, [page, pages.length, onNextChapter]);
  const prev = useCallback(() => {
    if (page > 0) setPage(p => p - 1);
    else onPrevChapter?.();
  }, [page, onPrevChapter]);

  const revealUi = useCallback(() => {
    setUi(true);
    clearTimeout(hideTimerRef.current);
    if (Number(hideDelay) > 0) hideTimerRef.current = setTimeout(() => setUi(false), Number(hideDelay) * 1000);
  }, [hideDelay]);

  useEffect(() => {
    const h = (e) => {
      revealUi();
      if (e.key === 'Escape') onClose?.();
      if (mode !== 'paged') return;
      if (e.key === 'ArrowLeft') (rtl ? next : prev)();
      if (e.key === 'ArrowRight') (rtl ? prev : next)();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [mode, rtl, next, prev, onClose, revealUi]);

  const changeMode = (m) => { setMode(m); setPref('zord_reader_mode', m); };
  const toggleRtl = () => { setRtl(v => { setPref('zord_reader_rtl', !v); return !v; }); };

  useEffect(() => {
    let alive = true;
    const enable = async () => {
      if (!keepAwake || !('wakeLock' in navigator)) return;
      try { wakeRef.current = await navigator.wakeLock.request('screen'); } catch { /* unsupported */ }
    };
    if (keepAwake) enable();
    return () => {
      if (!alive) return;
      alive = false;
      wakeRef.current?.release?.().catch?.(() => {});
      wakeRef.current = null;
    };
  }, [keepAwake]);

  useEffect(() => {
    if (Number(hideDelay) > 0) revealUi();
    return () => clearTimeout(hideTimerRef.current);
  }, [hideDelay, revealUi]);

  // Paged mode taps: outer thirds turn the page, middle toggles the bars
  const onPagedTap = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (x > 0.33 && x < 0.67) { setUi(v => !v); return; }
    const leftSide = x <= 0.33;
    if (rtl ? leftSide : !leftSide) next(); else prev();
  };

  const credit = useMemo(() => {
    if (!attribution) return null;
    if (attribution.name) return `${attribution.source} • ${attribution.name}`;
    return [attribution.source, attribution.group ? `ترجمة: ${attribution.group}` : null, attribution.lang ? attribution.lang.toUpperCase() : null].filter(Boolean).join(' • ');
  }, [attribution]);

  const header = (
    <div className={`absolute inset-x-0 top-0 z-20 transition-opacity ${ui ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      style={{ paddingTop: 'var(--safe-top)', background: 'linear-gradient(to bottom, rgba(0,0,0,0.9), rgba(0,0,0,0))' }}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button onClick={onClose} aria-label="إغلاق" className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white"><X size={18} /></button>
        <div className="flex-1 min-w-0">
          <p className="text-white text-sm font-black truncate" dir="auto">{chapterTitle}</p>
          {credit && (
            attribution?.url
              ? <a href={attribution.url} target="_blank" rel="noopener noreferrer" className="block text-white/55 text-[10.5px] truncate underline-offset-2 hover:underline">{credit}</a>
              : <p className="text-white/55 text-[10.5px] truncate">{credit}</p>
          )}
        </div>
        <button onClick={() => setPanel(v => !v)} aria-label="إعدادات القارئ" className={`w-9 h-9 rounded-full flex items-center justify-center text-white ${panel ? 'bg-white/25' : 'bg-white/10'}`}><Settings2 size={17} /></button>
      </div>
      {panel && (
        <div className="mx-3 mb-2 max-h-[58vh] overflow-y-auto rounded-2xl bg-black/90 border border-white/10 p-3 space-y-2.5">
          <div className="flex gap-1.5">
            {[
              { key: 'vertical', label: 'تمرير عمودي', Icon: Rows3 },
              { key: 'paged', label: 'صفحة بصفحة', Icon: BookOpen },
            ].map(({ key, label, Icon }) => (
              <button key={key} onClick={() => changeMode(key)}
                className={`flex-1 h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${mode === key ? 'bg-neon text-primary-foreground' : 'bg-white/10 text-white/80'}`}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          {mode === 'paged' && (
            <button onClick={toggleRtl} className="w-full h-9 rounded-xl bg-white/10 text-white/85 text-xs font-bold flex items-center justify-center gap-1.5">
              <ArrowLeftRight size={14} /> اتجاه القراءة: {rtl ? 'من اليمين لليسار (مانجا)' : 'من اليسار لليمين'}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="rounded-xl bg-white/10 px-2 py-2 text-[10px] text-white/70">
              عرض الصفحة <span dir="ltr" className="font-bold text-white">{pageWidth}%</span>
              <input type="range" min="70" max="100" value={pageWidth} onChange={e => { setPageWidth(e.target.value); setPref('zord_manga_width', e.target.value); }} className="mt-1 w-full accent-neon" />
            </label>
            <label className="rounded-xl bg-white/10 px-2 py-2 text-[10px] text-white/70">
              سطوع الواجهة <span dir="ltr" className="font-bold text-white">{brightness}%</span>
              <input type="range" min="60" max="100" value={brightness} onChange={e => { setBrightness(e.target.value); setPref('zord_manga_brightness', e.target.value); }} className="mt-1 w-full accent-neon" />
            </label>
            <label className="rounded-xl bg-white/10 px-2 py-2 text-[10px] text-white/70">
              تباعد الصفحات <span dir="ltr" className="font-bold text-white">{gap}px</span>
              <input type="range" min="0" max="24" value={gap} onChange={e => { setGap(e.target.value); setPref('zord_manga_gap', e.target.value); }} className="mt-1 w-full accent-neon" />
            </label>
            <label className="rounded-xl bg-white/10 px-2 py-2 text-[10px] text-white/70">
              التحميل المسبق <span dir="ltr" className="font-bold text-white">{preloadCount} صفحات</span>
              <input type="range" min="1" max="6" value={preloadCount} onChange={e => { setPreloadCount(e.target.value); setPref('zord_reader_preload', e.target.value); }} className="mt-1 w-full accent-neon" />
            </label>
            <label className="rounded-xl bg-white/10 px-2 py-2 text-[10px] text-white/70">
              إخفاء الأدوات تلقائياً
              <select value={hideDelay} onChange={e => { setHideDelay(e.target.value); setPref('zord_reader_hide_delay', e.target.value); }}
                className="mt-1 block w-full rounded-lg bg-black/50 px-2 py-1 text-white">
                <option value="0">إيقاف</option><option value="3">بعد 3 ثوانٍ</option><option value="5">بعد 5 ثوانٍ</option><option value="10">بعد 10 ثوانٍ</option>
              </select>
            </label>
            <button onClick={() => { setKeepAwake(v => { setPref('zord_manga_wake', !v); return !v; }); }}
              className={`rounded-xl px-2 py-2 text-[10px] font-bold ${keepAwake ? 'bg-neon text-primary-foreground' : 'bg-white/10 text-white/75'}`}>
              إبقاء الشاشة تعمل
            </button>
          </div>
          <div className="rounded-xl bg-white/10 px-2 py-2">
            <p className="mb-2 text-[10px] text-white/70">خلفية القارئ</p>
            <div className="flex items-center gap-2">
              {[['#000000', 'أسود'], ['#171717', 'رمادي'], ['#f4f0e6', 'ورقي']].map(([color, label]) => (
                <button key={color} onClick={() => { setBackground(color); setPref('zord_manga_bg', color); }}
                  aria-label={label} title={label}
                  className={`h-7 flex-1 rounded-lg border ${background === color ? 'border-neon ring-1 ring-neon' : 'border-white/20'}`}
                  style={{ background: color }} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const footer = (
    <div className={`absolute inset-x-0 bottom-0 z-20 transition-opacity ${ui ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      style={{ paddingBottom: 'var(--safe-bottom)', background: 'linear-gradient(to top, rgba(0,0,0,0.92), rgba(0,0,0,0))' }}>
      <div className="px-3 pt-6 pb-3 space-y-2">
        {pages.length > 0 && (
          <div className="flex items-center gap-2" dir={mode === 'paged' && rtl ? 'rtl' : 'ltr'}>
            <input type="range" min={0} max={pages.length - 1} value={page}
              onChange={e => {
                const p = Number(e.target.value); setPage(p);
                if (mode === 'vertical') pageRefs.current[p]?.scrollIntoView({ block: 'start' });
              }}
              aria-label="الانتقال إلى صفحة" className="flex-1 accent-neon" />
            <span className="text-white text-xs font-bold tabular-nums w-14 text-center" dir="ltr">{page + 1} / {pages.length}</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <button onClick={onPrevChapter || undefined} disabled={!onPrevChapter}
            className="flex items-center gap-1 h-9 px-3 rounded-full bg-white/10 text-white text-xs font-bold disabled:opacity-30">
            <ChevronRight size={15} /> الفصل السابق
          </button>
          {currentChapter && totalChapters ? <span className="text-white/60 text-[11px]">{currentChapter} / {totalChapters}</span> : <span />}
          <button onClick={onNextChapter || undefined} disabled={!onNextChapter}
            className="flex items-center gap-1 h-9 px-3 rounded-full bg-neon text-primary-foreground text-xs font-bold disabled:opacity-30">
            الفصل التالي <ChevronLeft size={15} />
          </button>
        </div>
      </div>
    </div>
  );

  if (loading) return (
    <Shell background={background}>{header}
      <div className="flex-1 flex flex-col items-center justify-center gap-3">
        <Loader2 size={30} className="text-neon animate-spin" />
        <p className="text-white/60 text-xs">جاري تحميل الفصل…</p>
      </div>
    </Shell>
  );

  if (error || !pages.length) return (
    <Shell background={background}>{header}
      <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
        <AlertCircle size={34} className="text-orange-400" />
        <p className="text-white/80 text-sm font-bold">{error || 'لا توجد صفحات في هذا الفصل'}</p>
        <div className="flex gap-2">
          {onRetry && <button onClick={onRetry} className="flex items-center gap-1.5 px-4 h-9 rounded-xl bg-neon text-primary-foreground text-xs font-bold"><RefreshCw size={13} /> إعادة المحاولة</button>}
          {onNextChapter && <button onClick={onNextChapter} className="px-4 h-9 rounded-xl bg-white/10 text-white text-xs font-bold">الفصل التالي</button>}
        </div>
      </div>
      {footer}
    </Shell>
  );

  return (
    <Shell background={background} onPointerMove={revealUi} onTouchStart={revealUi}>
      {header}
      {mode === 'vertical' ? (
        <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain" onClick={() => { if (Number(hideDelay) === 0) setUi(v => !v); else revealUi(); }} style={{ filter: `brightness(${brightness}%)` }}>
          <div className="mx-auto" style={{ maxWidth: `${Math.round(768 * Number(pageWidth) / 100)}px`, paddingInline: 0 }}>
            {pages.map((src, idx) => (
              <div key={src} data-idx={idx} ref={el => { pageRefs.current[idx] = el; }} className="w-full" style={{ minHeight: Math.abs(idx - page) > 6 ? '60vh' : undefined, marginBottom: `${gap}px` }}>
                {Math.abs(idx - page) <= 6
                  ? <PageImg src={src} alt={`صفحة ${idx + 1}`} className="w-full h-auto block" eager={idx < 3} />
                  : <div className="w-full h-[60vh] flex items-center justify-center text-white/20 text-xs">{idx + 1}</div>}
              </div>
            ))}
            {onNextChapter && (
              <button onClick={(e) => { e.stopPropagation(); onNextChapter(); }}
                className="w-full my-6 py-4 rounded-2xl bg-neon text-primary-foreground font-black text-sm">الفصل التالي</button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center overflow-hidden" onClick={e => { revealUi(); onPagedTap(e); }} style={{ filter: `brightness(${brightness}%)` }}>
          <div style={{ width: `${pageWidth}%`, height: '85dvh' }} className="flex items-center justify-center">
            <PageImg key={pages[page]} src={pages[page]} alt={`صفحة ${page + 1}`} className="max-w-full max-h-[85vh] mx-auto object-contain" eager />
          </div>
        </div>
      )}
      {footer}
    </Shell>
  );
}
