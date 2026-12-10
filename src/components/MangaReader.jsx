/**
 * MangaReader — full-screen chapter reader.
 *
 * Reading modes: RTL (manga) and LTR, each as single page or two-page spread,
 * plus a vertical webtoon / long-strip mode with adjustable page gap.
 * Display: fit to width / fit to height / original size, pinch + Ctrl-wheel
 * zoom (double-tap to zoom), brightness + warmth eye-care filter, background
 * (AMOLED black, dark gray, light).
 * Navigation: next 3 pages decoded in memory ahead of time, keyboard arrows,
 * tap zones, a thumbnail scrubber, and an end-of-chapter card that moves to
 * the next chapter (which rotates the offline window).
 * Source credit (MangaDex group, or the local file name) stays visible.
 */
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  X, ChevronLeft, ChevronRight, Rows3, BookOpen, Loader2, AlertCircle, RefreshCw, Settings2,
  Columns2, Square, MoveHorizontal, MoveVertical, Maximize2, Sun, Flame, LayoutGrid, CheckCircle2,
} from 'lucide-react';

const pref = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* ignore */ } };

// Old saved values: zord_reader_mode = 'vertical' | 'paged' (+ zord_reader_rtl)
function initialMode() {
  const m = pref('zord_reader_mode', 'vertical');
  if (m === 'paged') return pref('zord_reader_rtl', 'true') === 'true' ? 'rtl' : 'ltr';
  return ['rtl', 'ltr', 'vertical'].includes(m) ? m : 'vertical';
}

const BACKGROUNDS = [
  { value: '#000000', label: 'أسود AMOLED' },
  { value: '#1c1c1e', label: 'رمادي داكن' },
  { value: '#f2f2f2', label: 'فاتح' },
];

// If a MangaDex page can't load directly, retry it once through our image relay.
const IMG_RELAY = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mdx-img?u=`;
const canRelay = (src) => /^https:\/\/([a-z0-9-]+\.)*(mangadex\.network|uploads\.mangadex\.org)\//.test(src || '');

function PageImg({ src, alt, style, className, eager, light }) {
  const [cur, setCur] = useState(src);
  const [state, setState] = useState('loading'); // loading | ok | failed
  useEffect(() => { setCur(src); setState('loading'); }, [src]);
  return (
    <div className="relative" style={state === 'ok' ? undefined : { minHeight: '55vh', minWidth: '40vw' }}>
      <img src={cur} alt={alt} className={className} style={style} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
        onLoad={() => setState('ok')}
        onError={() => {
          if (cur === src && canRelay(src)) setCur(IMG_RELAY + encodeURIComponent(src));
          else setState('failed');
        }} />
      {state !== 'ok' && (
        <div className={`absolute inset-0 flex items-center justify-center text-xs pointer-events-none ${light ? 'text-black/40' : 'text-white/30'}`}>
          {state === 'failed' ? 'تعذّر تحميل هذه الصفحة' : <span className={`w-6 h-6 rounded-full border-2 animate-spin ${light ? 'border-black/15 border-t-black/60' : 'border-white/20 border-t-white/70'}`} />}
        </div>
      )}
    </div>
  );
}

const Seg = ({ options, value, onChange }) => (
  <div className="flex gap-1.5">
    {options.map(([v, l, I]) => (
      <button key={v} onClick={() => onChange(v)}
        className={`flex-1 h-9 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 ${value === v ? 'bg-neon text-primary-foreground' : 'bg-white/10 text-white/80'}`}>
        {I && <I size={13} />} {l}
      </button>
    ))}
  </div>
);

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
  onComplete,                // called once when the last page is reached
  nextLabel,                 // e.g. "الفصل 12"
}) {
  const [mode, setModeState] = useState(initialMode);                                  // 'rtl' | 'ltr' | 'vertical'
  const [spread, setSpreadState] = useState(() => pref('zord_reader_spread', 'single')); // 'single' | 'double'
  const [fit, setFitState] = useState(() => pref('zord_reader_fit', 'width'));          // 'width' | 'height' | 'original'
  const [gap, setGapState] = useState(() => Number(pref('zord_reader_gap', '0')));
  const [bright, setBrightState] = useState(() => Number(pref('zord_reader_brightness', '1')));
  const [warmth, setWarmthState] = useState(() => Number(pref('zord_reader_warmth', '0')));
  const [bg, setBgState] = useState(() => pref('zord_manga_bg', '#000000'));
  const [page, setPage] = useState(0);
  const [atEnd, setAtEnd] = useState(false);       // paged: showing the end-of-chapter card
  const [ui, setUi] = useState(true);
  const [panel, setPanel] = useState(false);
  const [thumbs, setThumbs] = useState(false);
  const [zoom, setZoom] = useState({ s: 1, x: 0, y: 0 });
  const scrollRef = useRef(null);
  const pageRefs = useRef([]);
  const completedRef = useRef(false);

  const light = ['#f2f2f2', '#ffffff', '#fff'].includes(String(bg).toLowerCase());
  const paged = mode !== 'vertical';
  const rtl = mode === 'rtl';
  const double = paged && spread === 'double';

  const setMode = (m) => { setModeState(m); setPref('zord_reader_mode', m); setZoom({ s: 1, x: 0, y: 0 }); };
  const setSpread = (v) => { setSpreadState(v); setPref('zord_reader_spread', v); };
  const setFit = (v) => { setFitState(v); setPref('zord_reader_fit', v); setZoom({ s: 1, x: 0, y: 0 }); };
  const setGap = (v) => { setGapState(v); setPref('zord_reader_gap', v); };
  const setBright = (v) => { setBrightState(v); setPref('zord_reader_brightness', v); };
  const setWarmth = (v) => { setWarmthState(v); setPref('zord_reader_warmth', v); };
  const setBg = (v) => { setBgState(v); setPref('zord_manga_bg', v); };

  // Two-page spreads: the first page (cover) stands alone, then pairs.
  const spreads = useMemo(() => {
    if (!double) return pages.map((_, i) => [i]);
    const out = [[0]];
    for (let i = 1; i < pages.length; i += 2) out.push(i + 1 < pages.length ? [i, i + 1] : [i]);
    return pages.length ? out : [];
  }, [pages, double]);
  const spreadIdx = Math.max(0, spreads.findIndex(s => s.includes(page)));

  // Start on the saved page when a chapter loads
  useEffect(() => {
    completedRef.current = false;
    setAtEnd(false);
    setZoom({ s: 1, x: 0, y: 0 });
    if (!pages.length) return;
    const start = Math.min(Math.max(initialPage || 0, 0), pages.length - 1);
    setPage(start);
    if (!paged) requestAnimationFrame(() => pageRefs.current[start]?.scrollIntoView({ block: 'start' }));
  }, [pages]); // eslint-disable-line react-hooks/exhaustive-deps

  // Progress + completion (last page reached)
  useEffect(() => {
    if (!pages.length) return;
    onPageChange?.(page, pages.length);
    const lastVisible = paged ? (spreads[spreadIdx] || []).includes(pages.length - 1) : page >= pages.length - 1;
    if (lastVisible && !completedRef.current) { completedRef.current = true; onComplete?.(page); }
  }, [page, pages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the next 3 pages decoded in memory (and the previous one)
  const preloaded = useRef(new Map());
  useEffect(() => {
    const want = new Set();
    for (let i = page - 1; i <= page + (double ? 5 : 3); i++) if (i >= 0 && i < pages.length) want.add(pages[i]);
    want.forEach((src) => {
      if (preloaded.current.has(src)) return;
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      img.decode?.().catch(() => {});
      preloaded.current.set(src, img);
    });
    preloaded.current.forEach((_, src) => { if (!want.has(src)) preloaded.current.delete(src); });
  }, [page, pages, double]);

  // Vertical mode: track the page in view
  useEffect(() => {
    if (paged || !pages.length) return;
    const ob = new IntersectionObserver((entries) => {
      entries.forEach(e => { if (e.isIntersecting) setPage(Number(e.target.dataset.idx)); });
    }, { root: scrollRef.current, threshold: 0.35 });
    pageRefs.current.forEach(el => el && ob.observe(el));
    return () => ob.disconnect();
  }, [paged, pages]);

  // Hide the app's bottom bar while reading
  useEffect(() => {
    const nav = document.getElementById('zord-layout-nav');
    if (nav) nav.style.display = 'none';
    document.body.style.overflow = 'hidden';
    return () => { if (nav) nav.style.display = ''; document.body.style.overflow = ''; };
  }, []);

  const goSpread = useCallback((i) => {
    setZoom({ s: 1, x: 0, y: 0 });
    setAtEnd(false);
    const s = spreads[Math.max(0, Math.min(spreads.length - 1, i))];
    if (s) setPage(s[0]);
  }, [spreads]);

  const next = useCallback(() => {
    if (paged) {
      if (atEnd) { onNextChapter?.(); return; }
      if (spreadIdx < spreads.length - 1) goSpread(spreadIdx + 1);
      else setAtEnd(true);
    } else {
      const el = scrollRef.current;
      if (el) el.scrollBy({ top: el.clientHeight * 0.85, behavior: 'smooth' });
    }
  }, [paged, atEnd, spreadIdx, spreads.length, goSpread, onNextChapter]);

  const prev = useCallback(() => {
    if (paged) {
      if (atEnd) { setAtEnd(false); return; }
      if (spreadIdx > 0) goSpread(spreadIdx - 1);
      else onPrevChapter?.();
    } else {
      const el = scrollRef.current;
      if (el) el.scrollBy({ top: -el.clientHeight * 0.85, behavior: 'smooth' });
    }
  }, [paged, atEnd, spreadIdx, goSpread, onPrevChapter]);

  const jumpTo = (p) => {
    setThumbs(false);
    if (paged) { const i = spreads.findIndex(s => s.includes(p)); goSpread(i < 0 ? 0 : i); }
    else { setPage(p); pageRefs.current[p]?.scrollIntoView({ block: 'start' }); }
  };

  useEffect(() => {
    const h = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'Escape') { if (panel) setPanel(false); else if (thumbs) setThumbs(false); else onClose?.(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); (paged ? (rtl ? next : prev) : prev)(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); (paged ? (rtl ? prev : next) : next)(); }
      else if (e.key === 'ArrowDown' && paged) { e.preventDefault(); next(); }
      else if (e.key === 'ArrowUp' && paged) { e.preventDefault(); prev(); }
      else if (e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
      else if (e.key === 'PageUp') { e.preventDefault(); prev(); }
      else if (e.key === 'Home') jumpTo(0);
      else if (e.key === 'End') jumpTo(pages.length - 1);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [paged, rtl, next, prev, onClose, panel, thumbs, pages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Zoom: pinch, Ctrl+wheel, double-tap; drag to pan when zoomed ──────────
  const pointers = useRef(new Map());
  const pinch = useRef(null);
  const pan = useRef(null);
  const lastTap = useRef(0);
  const tapStart = useRef(null);

  const clampZoom = (z) => ({ ...z, s: Math.max(1, Math.min(4, z.s)) });

  const onDown = (e) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: zoom.s };
      tapStart.current = null;
    } else {
      tapStart.current = { x: e.clientX, y: e.clientY, t: Date.now() };
      if (zoom.s > 1) pan.current = { x: e.clientX, y: e.clientY, ox: zoom.x, oy: zoom.y };
    }
  };
  const onMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      setZoom(z => clampZoom({ ...z, s: pinch.current.s * (d / pinch.current.d) }));
    } else if (pan.current) {
      setZoom(z => ({ ...z, x: pan.current.ox + (e.clientX - pan.current.x), y: pan.current.oy + (e.clientY - pan.current.y) }));
    }
  };
  const onUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const wasPan = pan.current && (Math.abs(e.clientX - pan.current.x) > 8 || Math.abs(e.clientY - pan.current.y) > 8);
    pan.current = null;
    const t = tapStart.current;
    tapStart.current = null;
    if (!t || wasPan || Math.abs(e.clientX - t.x) > 10 || Math.abs(e.clientY - t.y) > 10 || Date.now() - t.t > 400) return;
    // double tap → zoom in / out
    if (Date.now() - lastTap.current < 280) {
      lastTap.current = 0;
      setZoom(z => (z.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 }));
      return;
    }
    lastTap.current = Date.now();
    if (zoom.s > 1) return;
    // tap zones: outer thirds turn the page, the middle shows / hides the bars
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (x > 0.3 && x < 0.7) { setUi(v => !v); return; }
    const leftSide = x <= 0.3;
    if (rtl ? leftSide : !leftSide) next(); else prev();
  };
  const onWheel = (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(z => clampZoom({ ...z, s: z.s * (e.deltaY < 0 ? 1.12 : 0.89) }));
  };
  useEffect(() => { if (zoom.s === 1 && (zoom.x || zoom.y)) setZoom({ s: 1, x: 0, y: 0 }); }, [zoom]);

  // Vertical zoom: Ctrl+wheel / pinch changes the strip width
  const [stripW, setStripW] = useState(() => Number(pref('zord_reader_strip', '768')));
  const onStripWheel = (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setStripW(w => { const v = Math.max(360, Math.min(1800, Math.round(w * (e.deltaY < 0 ? 1.1 : 0.9)))); setPref('zord_reader_strip', v); return v; });
  };

  const filter = `brightness(${bright}) sepia(${warmth}) saturate(${1 + warmth * 0.3}) hue-rotate(-${warmth * 12}deg)`;
  const fitStyle = (count) => {
    if (fit === 'original') return { maxWidth: 'none', maxHeight: 'none' };
    if (fit === 'height') return { height: '100dvh', width: 'auto', maxWidth: `${100 / count}vw`, objectFit: 'contain' };
    return { width: `${100 / count}vw`, maxWidth: count === 1 ? '900px' : '50vw', height: 'auto' };
  };

  const credit = useMemo(() => {
    if (!attribution) return null;
    if (attribution.name) return `${attribution.source} • ${attribution.name}`;
    return [attribution.source, attribution.group ? `ترجمة: ${attribution.group}` : null, attribution.lang ? attribution.lang.toUpperCase() : null].filter(Boolean).join(' • ');
  }, [attribution]);

  const visiblePages = paged ? (spreads[spreadIdx] || []) : [page];
  const pageLabel = paged && visiblePages.length > 1 ? `${visiblePages[0] + 1}-${visiblePages[1] + 1}` : `${page + 1}`;

  const header = (
    <div className={`absolute inset-x-0 top-0 z-20 transition-opacity ${ui || panel ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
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
        {pages.length > 1 && (
          <button onClick={() => setThumbs(v => !v)} aria-label="الصفحات" className={`w-9 h-9 rounded-full flex items-center justify-center text-white ${thumbs ? 'bg-white/25' : 'bg-white/10'}`}><LayoutGrid size={16} /></button>
        )}
        <button onClick={() => setPanel(v => !v)} aria-label="إعدادات القارئ" className={`w-9 h-9 rounded-full flex items-center justify-center text-white ${panel ? 'bg-white/25' : 'bg-white/10'}`}><Settings2 size={17} /></button>
      </div>
      {panel && (
        <div className="mx-3 mb-2 rounded-2xl bg-black/90 border border-white/10 p-3 space-y-3 max-h-[70vh] overflow-y-auto">
          <div>
            <p className="text-white/50 text-[10.5px] font-bold mb-1.5">طريقة القراءة</p>
            <Seg value={mode} onChange={setMode} options={[['rtl', 'يمين ← يسار', BookOpen], ['ltr', 'يسار → يمين', BookOpen], ['vertical', 'ويبتون', Rows3]]} />
          </div>
          {paged ? (
            <>
              <div>
                <p className="text-white/50 text-[10.5px] font-bold mb-1.5">عرض الصفحات</p>
                <Seg value={spread} onChange={setSpread} options={[['single', 'صفحة واحدة', Square], ['double', 'صفحتان', Columns2]]} />
              </div>
              <div>
                <p className="text-white/50 text-[10.5px] font-bold mb-1.5">ملاءمة الصورة</p>
                <Seg value={fit} onChange={setFit} options={[['width', 'العرض', MoveHorizontal], ['height', 'الارتفاع', MoveVertical], ['original', 'الأصلي', Maximize2]]} />
              </div>
            </>
          ) : (
            <div>
              <p className="text-white/50 text-[10.5px] font-bold mb-1.5">المسافة بين الصفحات: {gap}px</p>
              <input type="range" min={0} max={48} step={2} value={gap} onChange={e => setGap(Number(e.target.value))} className="w-full accent-neon" />
            </div>
          )}
          <div>
            <p className="text-white/50 text-[10.5px] font-bold mb-1.5 flex items-center gap-1"><Sun size={11} /> السطوع: {Math.round(bright * 100)}%</p>
            <input type="range" min={0.3} max={1} step={0.05} value={bright} onChange={e => setBright(Number(e.target.value))} className="w-full accent-neon" />
          </div>
          <div>
            <p className="text-white/50 text-[10.5px] font-bold mb-1.5 flex items-center gap-1"><Flame size={11} /> الدفء (حماية العين): {Math.round(warmth * 100)}%</p>
            <input type="range" min={0} max={0.6} step={0.05} value={warmth} onChange={e => setWarmth(Number(e.target.value))} className="w-full accent-neon" />
          </div>
          <div>
            <p className="text-white/50 text-[10.5px] font-bold mb-1.5">الخلفية</p>
            <div className="flex gap-1.5">
              {BACKGROUNDS.map(b => (
                <button key={b.value} onClick={() => setBg(b.value)}
                  className={`flex-1 h-9 rounded-xl text-[11px] font-bold border-2 ${bg === b.value ? 'border-neon' : 'border-white/10'}`}
                  style={{ background: b.value, color: b.value === '#f2f2f2' ? '#111' : '#fff' }}>{b.label}</button>
              ))}
            </div>
          </div>
          <p className="text-white/35 text-[10px] leading-relaxed">اضغط مرتين للتكبير، أو استخدم إصبعين. الأسهم ومسافة للتنقل، Home / End لأول وآخر صفحة.</p>
        </div>
      )}
    </div>
  );

  const thumbStrip = thumbs && pages.length > 0 && (
    <div className="absolute inset-x-0 bottom-0 z-30 bg-black/95 border-t border-white/10" style={{ paddingBottom: 'var(--safe-bottom)' }}>
      <div className="flex gap-2 overflow-x-auto px-3 py-3" dir={paged && rtl ? 'rtl' : 'ltr'}>
        {pages.map((src, i) => (
          <button key={src} onClick={() => jumpTo(i)} ref={el => { if (el && i === page) el.scrollIntoView({ inline: 'center', block: 'nearest' }); }}
            className={`relative flex-shrink-0 w-16 h-24 rounded-lg overflow-hidden border-2 ${visiblePages.includes(i) ? 'border-neon' : 'border-transparent opacity-70'}`}>
            <img src={src} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" draggable={false} />
            <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[9px] font-bold text-center">{i + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const footer = (
    <div className={`absolute inset-x-0 bottom-0 z-20 transition-opacity ${ui && !thumbs ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      style={{ paddingBottom: 'var(--safe-bottom)', background: 'linear-gradient(to top, rgba(0,0,0,0.92), rgba(0,0,0,0))' }}>
      <div className="px-3 pt-6 pb-3 space-y-2">
        {pages.length > 0 && (
          <div className="flex items-center gap-2" dir={paged && rtl ? 'rtl' : 'ltr'}>
            <input type="range" min={0} max={pages.length - 1} value={page}
              onChange={e => jumpTo(Number(e.target.value))}
              aria-label="الانتقال إلى صفحة" className="flex-1 accent-neon" />
            <span className="text-white text-xs font-bold tabular-nums min-w-14 text-center" dir="ltr">{pageLabel} / {pages.length}</span>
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

  const endCard = (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center" dir="rtl">
      <CheckCircle2 size={40} className="text-neon" />
      <p className={`text-base font-black ${light ? 'text-black' : 'text-white'}`}>انتهى الفصل</p>
      {onNextChapter ? (
        <>
          <p className={`text-xs ${light ? 'text-black/60' : 'text-white/60'}`}>{nextLabel ? `التالي: ${nextLabel}` : 'الفصل التالي جاهز'}</p>
          <button onClick={(e) => { e.stopPropagation(); onNextChapter(); }} className="px-6 h-11 rounded-2xl bg-neon text-primary-foreground font-black text-sm">الفصل التالي</button>
        </>
      ) : (
        <p className={`text-xs ${light ? 'text-black/60' : 'text-white/60'}`}>هذا آخر فصل متاح</p>
      )}
      {paged && <button onClick={(e) => { e.stopPropagation(); setAtEnd(false); }} className={`text-xs font-bold ${light ? 'text-black/50' : 'text-white/50'}`}>العودة لآخر صفحة</button>}
    </div>
  );

  if (loading) return (
    <div className="fixed inset-0 z-[150] flex flex-col select-none" style={{ background: bg }} dir="rtl">{header}
      <div className="flex-1 flex flex-col items-center justify-center gap-3">
        <Loader2 size={30} className="text-neon animate-spin" />
        <p className={`text-xs ${light ? 'text-black/60' : 'text-white/60'}`}>جاري تحميل الفصل…</p>
      </div>
    </div>
  );

  if (error || !pages.length) return (
    <div className="fixed inset-0 z-[150] flex flex-col select-none" style={{ background: bg }} dir="rtl">{header}
      <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
        <AlertCircle size={34} className="text-orange-400" />
        <p className={`text-sm font-bold ${light ? 'text-black/80' : 'text-white/80'}`}>{error || 'لا توجد صفحات في هذا الفصل'}</p>
        <div className="flex gap-2">
          {onRetry && <button onClick={onRetry} className="flex items-center gap-1.5 px-4 h-9 rounded-xl bg-neon text-primary-foreground text-xs font-bold"><RefreshCw size={13} /> إعادة المحاولة</button>}
          {onNextChapter && <button onClick={onNextChapter} className="px-4 h-9 rounded-xl bg-white/10 text-white text-xs font-bold">الفصل التالي</button>}
        </div>
      </div>
      {footer}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[150] flex flex-col select-none" style={{ background: bg }} dir="rtl">
      {header}
      {!paged ? (
        <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain" onClick={() => setUi(v => !v)} onWheel={onStripWheel}>
          <div className="mx-auto" style={{ maxWidth: `${stripW}px`, filter }}>
            {pages.map((src, idx) => (
              <div key={src} data-idx={idx} ref={el => { pageRefs.current[idx] = el; }} className="w-full"
                style={{ marginBottom: idx < pages.length - 1 ? gap : 0, minHeight: Math.abs(idx - page) > 6 ? '60vh' : undefined }}>
                {Math.abs(idx - page) <= 6
                  ? <PageImg src={src} alt={`صفحة ${idx + 1}`} className="w-full h-auto block" eager={idx < 3} light={light} />
                  : <div className={`w-full h-[60vh] flex items-center justify-center text-xs ${light ? 'text-black/20' : 'text-white/20'}`}>{idx + 1}</div>}
              </div>
            ))}
          </div>
          {endCard}
        </div>
      ) : atEnd ? (
        <div className="flex-1 flex items-center justify-center" onClick={() => setUi(v => !v)}>{endCard}</div>
      ) : (
        <div className={`flex-1 relative ${fit === 'original' || zoom.s > 1 ? 'overflow-auto' : 'overflow-hidden'} touch-none`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
          {/* dir=ltr so that RTL spreads put the earlier page on the RIGHT (manga order) */}
          <div dir="ltr" className={`min-h-full flex items-center justify-center ${rtl ? 'flex-row-reverse' : 'flex-row'}`}
            style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})`, transformOrigin: 'center', transition: pinch.current || pan.current ? 'none' : 'transform 0.15s ease-out', filter }}>
            {visiblePages.map(i => (
              <PageImg key={pages[i]} src={pages[i]} alt={`صفحة ${i + 1}`} className="block select-none" style={fitStyle(visiblePages.length)} eager light={light} />
            ))}
          </div>
        </div>
      )}
      {footer}
      {thumbStrip}
    </div>
  );
}
