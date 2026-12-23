/**
 * MangaReader — full-screen chapter reader, laid out like a modern web reader
 * (Comix-style): the page fills the screen, a floating chapter pill
 * (‹ الفصل 80 / 82 ›), a slim vertical tool rail, a zoom control in the corner
 * and a thin page rail along the edge. Panels open as centred cards.
 *
 * Reading modes: RTL / LTR (single page or two-page spread) and vertical
 * webtoon with adjustable gap. Display: fit width / height / original, pinch,
 * Ctrl+wheel and button zoom, brightness + warmth filter, AMOLED / gray /
 * light background. Next 3 pages are decoded ahead, keyboard + tap zones,
 * auto-scroll, fullscreen, chapter list with search, end-of-chapter card.
 * MangaDex + translation-team credit stays visible at the end of each chapter.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { findNonStory, croppedPage } from '../lib/readerSmart';
import { isEco } from '../lib/ecoMode';
import { useLang } from '../lib/i18n';
import {
  getPageTranslation, cachedPageTranslation,
  translationErrorMessage, isTranslatablePage,
} from '../lib/mangaTranslate';
import { samplePageFills } from '../lib/pageFill';
import { fitType, SUB_FONT, SUB_WEIGHT, LATIN_LINE, ARABIC_LINE, FALLBACK_FILL, FALLBACK_INK } from '../lib/subStyle';
import AutoRetry from '@/components/AutoRetry';
import ErrorDetails from '@/components/diagnostics/ErrorDetails';
import { reportError } from '@/lib/errorMonitor';
import { getPref, setPref as setPrefLogical, getScopedPref, setScopedPref } from '@/lib/prefs';
import { openMiniReader } from '@/lib/miniScreen';
import {
  X, ChevronLeft, ChevronRight, Rows3, BookOpen, Loader2, AlertCircle, Settings,
  Columns2, Square, MoveHorizontal, MoveVertical, Maximize2, Minimize2, Sun, Flame, CheckCircle2,
  List, Play, Pause, Minus, Plus, Search, ArrowUpDown, ArrowUp, ExternalLink, Languages, Expand, Hourglass, Sparkles, PictureInPicture2,
} from 'lucide-react';

const ACCENT = '#DC143C';
const PREF_ALIASES = {
  zord_reader_mode: 'readerMode', zord_reader_rtl: 'readerRtl', zord_manga_bg: 'mangaBg',
  zord_quality: 'quality', zord_sub_size: 'subSize', zord_sub_color: 'subColor',
  zord_sub_bg: 'subBg', zord_sub_lang: 'subLang', zord_autoplay: 'autoplay',
};
const pref = (k, d) => {
  const key = PREF_ALIASES[k] || k;
  const value = PREF_ALIASES[k] ? getPref(key, d) : getScopedPref(key, d, key);
  return value === null || value === undefined ? d : String(value);
};
const setPref = (k, v) => {
  const key = PREF_ALIASES[k] || k;
  if (PREF_ALIASES[k]) setPrefLogical(key, v);
  else setScopedPref(key, v);
};

// Smart translation target: always the opposite of the page's own language.
// English chapters are shown in Arabic, Arabic chapters in English.
const targetLangFor = (lang) => (String(lang || '').toLowerCase().startsWith('ar') ? 'en' : 'ar');

// Old saved values: zord_reader_mode = 'vertical' | 'paged' (+ zord_reader_rtl)
function initialMode() {
  const m = pref('zord_reader_mode', 'vertical');
  if (m === 'paged') return pref('zord_reader_rtl', 'true') === 'true' ? 'rtl' : 'ltr';
  return ['rtl', 'ltr', 'vertical'].includes(m) ? m : 'vertical';
}

const BACKGROUNDS = [
  { value: '#000000', key: 'amoled' },
  { value: '#1c1c1e', key: 'darkGray' },
  { value: '#f2f2f2', key: 'light' },
];
const SCROLL_SPEEDS = [{ v: 40, key: 'slow' }, { v: 80, key: 'medium' }, { v: 150, key: 'fast' }];

// If a MangaDex page can't load directly, retry it once through our image relay.
const IMG_RELAY = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mdx-img?u=`;
const canRelay = (src) => /^https:\/\/([a-z0-9-]+\.)*(mangadex\.network|uploads\.mangadex\.org)\//.test(src || '');

function PageImg({ src, alt, style, className, eager, light, crop }) {
  const { t } = useLang();
  const [cur, setCur] = useState(src);
  const [state, setState] = useState('loading'); // loading | ok | failed
  useEffect(() => { setCur(src); setState('loading'); }, [src]);
  // Blank top/bottom margins removed in the background; the cropped copy swaps in when ready
  useEffect(() => {
    if (!crop) { setCur(src); return undefined; }
    let alive = true;
    croppedPage(src).then((u) => { if (alive && u) setCur(u); });
    return () => { alive = false; };
  }, [src, crop]);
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
          {state === 'failed' ? t('mangaReader.pageLoadFailed') : <span className={`w-7 h-7 rounded-full border-2 animate-spin ${light ? 'border-black/15 border-t-black/60' : 'border-white/15 border-t-white/70'}`} />}
        </div>
      )}
    </div>
  );
}

/**
 * BubbleLayer — the page re-lettered: every bubble keeps its own shape, fill and
 * ink, and only the words change. The fill is read from the artwork bitmap (a
 * model's "dark/light" hint is never trusted); when sampling is impossible the
 * patch is paper white, never black. Type is measured with a canvas against the
 * bubble's real pixel box, so Hebrew/Arabic ascenders and descenders are not
 * clipped.
 */
function FitText({ text, lang }) {
  const ref = useRef(null);
  const [type, setType] = useState({ size: 0, line: lang === 'ar' ? ARABIC_LINE : LATIN_LINE });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const apply = () => {
      const fit = fitType(text, el.clientWidth, el.clientHeight, lang);
      setType((prev) => (prev.size === fit.size && prev.line === fit.line ? prev : fit));
    };
    apply();
    let ro = null;
    try { ro = new ResizeObserver(apply); ro.observe(el); } catch { /* older engines */ }
    const fonts = typeof document !== 'undefined' ? document.fonts : null;
    if (fonts?.ready?.then) fonts.ready.then(apply).catch(() => {});
    return () => ro?.disconnect();
  }, [text, lang]);
  return (
    <span ref={ref} className="w-full h-full flex items-center justify-center overflow-hidden text-center"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      style={{
        fontFamily: SUB_FONT,
        fontWeight: SUB_WEIGHT,
        fontSize: type.size ? `${type.size}px` : '11px',
        lineHeight: type.line,
        padding: '0.04em 0.1em',
        overflowWrap: 'anywhere',
        wordBreak: 'break-word',
      }}>
      {text}
    </span>
  );
}

function BubbleLayer({ bubbles, lang, onOpen, fills = null, plate = false }) {
  if (!bubbles?.length) return null;
  return (
    <div className="absolute inset-0 z-[2] pointer-events-none">
      {bubbles.map((b, i) => {
        const [ymin, xmin, ymax, xmax] = (b.box || []).map(Number);
        if (![ymin, xmin, ymax, xmax].every(Number.isFinite)) return null;
        const top = Math.max(0, Math.min(100, ymin / 10));
        const left = Math.max(0, Math.min(100, xmin / 10));
        const width = Math.max(3, Math.min(100 - left, (xmax - xmin) / 10));
        const height = Math.max(3, Math.min(100 - top, (ymax - ymin) / 10));
        const sampled = fills?.[i];
        const bg = plate ? 'rgba(10,10,12,0.74)' : (sampled?.bg || FALLBACK_FILL);
        const fg = plate ? '#ffffff' : (sampled?.fg || FALLBACK_INK);
        return (
          <button key={`${i}-${String(b.text || '').slice(0, 12)}`}
            onClick={(e) => { e.stopPropagation(); onOpen?.(b); }}
            className="absolute pointer-events-auto overflow-hidden flex items-center justify-center text-center transition-opacity hover:opacity-95"
            style={{
              top: `${top}%`, left: `${left}%`, width: `${width}%`, height: `${height}%`,
              background: bg,
              color: fg,
              borderRadius: '0.5em',
              boxShadow: `0 0 0 0.06em ${bg}`,
            }}
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            title={b.text}>
            <FitText text={b.text} lang={lang} />
          </button>
        );
      })}
    </div>
  );
}

/** BubbleLayer + the artwork fills for that page (sampled once, then cached). */
function TranslatedLayer({ src, bubbles, lang, onOpen, plate }) {
  const [fills, setFills] = useState(null);
  useEffect(() => {
    let alive = true;
    setFills(null);
    if (src && bubbles?.length) {
      samplePageFills(src, bubbles)
        .then((f) => { if (alive) setFills(f); })
        .catch(() => { if (alive) setFills(null); });
    }
    return () => { alive = false; };
  }, [src, bubbles]);
  return <BubbleLayer bubbles={bubbles} lang={lang} onOpen={onOpen} fills={fills} plate={plate} />;
}

const Seg = ({ options, value, onChange }) => (
  <div className="flex gap-1.5">
    {options.map(([v, l, I]) => (
      <button key={v} onClick={() => onChange(v)}
        className={`flex-1 h-9 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${value === v ? 'text-white' : 'bg-white/[0.06] text-white/75 hover:bg-white/10'}`}
        style={value === v ? { background: ACCENT } : undefined}>
        {I && <I size={13} />} {l}
      </button>
    ))}
  </div>
);

// Floating glass panel used by the pill, rail and zoom control
const glass = 'bg-[#16181b]/90 backdrop-blur-md border border-white/[0.08] shadow-[0_8px_30px_-10px_rgba(0,0,0,0.8)]';

function RailBtn({ icon: Icon, label, onClick, active }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.82 }}
      whileHover={{ scale: 1.08 }}
      transition={{ type: 'spring', stiffness: 520, damping: 26 }}
      onClick={(e) => { e.stopPropagation(); onClick?.(); }}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={`relative w-10 h-10 flex items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${active ? 'text-white shadow-[0_6px_18px_-8px_rgba(220,20,60,.9)]' : 'text-white/70 hover:text-white hover:bg-white/[0.07]'}`}
      style={active ? { background: `linear-gradient(145deg, ${ACCENT}, #9f0b20)` } : undefined}>
      <Icon size={18} strokeWidth={1.8} />
    </motion.button>
  );
}

function Modal({ title, onClose, children }) {
  const { t, dir } = useLang();
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[170] flex items-center justify-center p-3 bg-black/65 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className={`w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl shadow-2xl ring-1 ring-white/10 ${glass}`}
        onClick={(e) => e.stopPropagation()}
        dir={dir}
      >
        <div className="flex items-center justify-between px-4 h-12 border-b border-white/[0.07] flex-shrink-0">
          <p className="text-white text-sm font-black">{title}</p>
          <motion.button whileTap={{ scale: 0.86 }} onClick={onClose} aria-label={t('mangaReader.close')} className="w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/[0.07]"><X size={16} /></motion.button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </motion.div>
    </motion.div>
  );
}

export default function MangaReader({
  pages: rawPages = [],
  loading = false,
  error = null,
  externalUrl = null,        // official page for a chapter that only exists as a link
  malId = '',                // work ids, only used to label error reports
  workKey = '',
  chapterNumber = '',
  lastChapterNumber = '',
  currentChapter,            // 1-based position in the reading list
  activeChapterIndex = null, // 1-based position of the chapter actually on screen (follows the scroll)
  chapters = null,           // [{ key, number, title, external }] in reading order
  onSelectChapter,
  onChapterChange,           // (0-based list index) fired when the reader crosses into another chapter
  chapterLangCode = '',      // language of the chapter that was opened ('ar' | 'en' | ...)
  chapterLang,               // 'auto' | 'ar' | 'en'
  onChapterLangChange,
  attribution = null,        // { source: 'MangaDex', group, url }
  initialPage = 0,
  initialScrollRatio = 0,
  onPageChange,
  onClose,
  onNextChapter,
  onPrevChapter,
  onRetry,
  onComplete,                // called once when the last page is reached
  nextLabel,                 // e.g. "الفصل 12"
  loadNextChapter,           // async () => ({ number, pages, lang, listIndex }) | null
}) {
  const { t, dir, lang } = useLang();
  const [skipNon, setSkipNonState] = useState(() => pref('zord_reader_skipnon', 'true') === 'true');
  const [cropOn, setCropState] = useState(() => pref('zord_reader_crop', 'true') === 'true');
  const [trim, setTrim] = useState({ key: '', head: 0, tail: 0 });   // pages dropped at the start / end
  const setSkipNon = (v) => { setSkipNonState(v); setPref('zord_reader_skipnon', String(v)); };
  const setCrop = (v) => { setCropState(v); setPref('zord_reader_crop', String(v)); };
  const rawKey = rawPages.length ? `${rawPages.length}|${rawPages[0]}|${rawPages[rawPages.length - 1]}` : '';
  useEffect(() => {
    if (!skipNon || !rawKey || isEco()) return undefined;
    let alive = true;
    findNonStory(rawPages).then((r) => { if (alive) setTrim({ key: rawKey, ...r }); }).catch(() => {});
    return () => { alive = false; };
  }, [rawKey, skipNon]);  
  const cut = skipNon && trim.key === rawKey ? trim : { head: 0, tail: 0 };
  const pages = useMemo(() => (cut.head || cut.tail ? rawPages.slice(cut.head, rawPages.length - cut.tail) : rawPages), [rawPages, cut.head, cut.tail]);
  // Say so, briefly: skipping pages silently -- even non-story ones -- would
  // be the app deciding for the reader without telling them. One dismissible
  // line per chapter is enough; it resets whenever a new chapter's pages load.
  const [trimNoticeOn, setTrimNoticeOn] = useState(true);
  useEffect(() => { setTrimNoticeOn(true); }, [rawKey]);
  const trimCount = cut.head + cut.tail;
  const [mode, setModeState] = useState(initialMode);                                  // 'rtl' | 'ltr' | 'vertical'
  const [spread, setSpreadState] = useState(() => pref('zord_reader_spread', 'single')); // 'single' | 'double'
  const [fit, setFitState] = useState(() => pref('zord_reader_fit', 'width'));          // 'width' | 'height' | 'original'
  const [gap, setGapState] = useState(() => Number(pref('zord_reader_gap', '0')));
  const [bright, setBrightState] = useState(() => Number(pref('zord_reader_brightness', '1')));
  const [warmth, setWarmthState] = useState(() => Number(pref('zord_reader_warmth', '0')));
  const [bg, setBgState] = useState(() => pref('zord_manga_bg', '#000000'));
  const [scrollSpeed, setScrollSpeedState] = useState(() => Number(pref('zord_reader_autospeed', '80')));
  const [page, setPage] = useState(0);
  const [atEnd, setAtEnd] = useState(false);       // paged: showing the end-of-chapter card
  const [ui, setUi] = useState(true);
  const [panel, setPanel] = useState(null);        // null | 'settings' | 'chapters' | 'help'
  const toggleChapters = useCallback(() => {
    setPanel((p) => (p === 'chapters' ? null : 'chapters'));
  }, []);
  // Page scrubber (Comix-style bottom bar): non-null while the reader is
  // actively dragging/tapping it, holding the page that drag position maps
  // to. null the rest of the time, when the bar just tracks `page` live.
  const [scrubPage, setScrubPage] = useState(null);
  // HUD visibility is explicit: a double tap hides or shows every control.
  const [zoom, setZoom] = useState({ s: 1, x: 0, y: 0 });
  const [auto, setAuto] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const [chQuery, setChQuery] = useState('');
  const [chDesc, setChDesc] = useState(true);
  // Chapters appended by the continuous scroll — reading never stops at a
  // chapter break while the next one exists.
  const [chain, setChain] = useState([]);
  const [chainEnd, setChainEnd] = useState(false);
  const [chainTick, setChainTick] = useState(0);
  const chainBusy = useRef(false);
  const chainFails = useRef(0);
  const chainSentinel = useRef(null);
  const rowRefs = useRef([]);
  // Chapter transitions: manual (‹ › in the pill / end card) is the default;
  // continuous appends the next chapter under this one while scrolling.
  const [continuous, setContinuousState] = useState(() => pref('zord_reader_chain', 'manual') === 'scroll');
  const setContinuous = (v) => {
    setContinuousState(v);
    setPref('zord_reader_chain', v ? 'scroll' : 'manual');
    if (!v) { setChain([]); setChainEnd(false); chainBusy.current = false; chainFails.current = 0; }
  };
  // The chapter currently on screen (0 = the one that was opened, then 1, 2…)
  const [activeGroup, setActiveGroup] = useState(0);
  const [viewRow, setViewRow] = useState(0);
  // Smart translation runs by itself: every page is shown in the opposite of
  // its own language (AR ⇄ EN), drawn as if the page had been lettered that way.
  const [trMap, setTrMap] = useState({});
  const [trBusy, setTrBusy] = useState({});
  const [trErr, setTrErr] = useState(null);
  const [trSheet, setTrSheet] = useState(null);
  const hudTap = useRef({ last: 0, timer: null });
  const toggleHud = useCallback(() => {
    if (hudTap.current.timer) {
      clearTimeout(hudTap.current.timer);
      hudTap.current.timer = null;
    }
    hudTap.current.last = 0;
    setPanel(null);
    setTrSheet(null);
    setUi(v => !v);
  }, []);
  // A single tap still turns the page in paged mode. Wait briefly so the
  // second tap of a double tap can cancel that turn and toggle the HUD.
  const registerTap = useCallback((singleAction) => {
    const now = Date.now();
    const state = hudTap.current;
    if (now - state.last < 280) {
      toggleHud();
      return;
    }
    state.last = now;
    if (!singleAction) return;
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      state.timer = null;
      singleAction();
    }, 280);
  }, [toggleHud]);
  useEffect(() => () => {
    if (hudTap.current.timer) clearTimeout(hudTap.current.timer);
  }, []);
  // Dark plate behind translated words: user option only, off by default.
  const [plate, setPlateState] = useState(() => pref('zord_tr_plate', 'off') === 'on');
  const setPlate = (v) => { setPlateState(v); setPref('zord_tr_plate', v ? 'on' : 'off'); };
  // One button switches the whole page between the translation and the
  // original lettering. Translation is the default.
  const [trView, setTrViewState] = useState(() => (pref('zord_tr_view', 'tr') === 'orig' ? 'orig' : 'tr'));
  const showTr = trView === 'tr';
  const toggleTrView = () => {
    const v = showTr ? 'orig' : 'tr';
    setTrViewState(v);
    setPref('zord_tr_view', v);
  };
  const trMapRef = useRef({});
  const trReq = useRef(new Set());
  const rootRef = useRef(null);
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
  const setScrollSpeed = (v) => { setScrollSpeedState(v); setPref('zord_reader_autospeed', v); };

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
    setAuto(false);
    setZoom({ s: 1, x: 0, y: 0 });
    if (!pages.length) return;
    const start = Math.min(Math.max((initialPage || 0) - (initialPage > 0 ? cut.head : 0), 0), pages.length - 1);
    setPage(start);
    if (!paged) {
      // Restore the exact in-page offset first (webtoon chapters can be one
      // very long image, so page 0 alone is not enough). Re-apply briefly while
      // images settle and the scroll height grows.
      let tries = 0;
      const apply = () => {
        const root = scrollRef.current;
        if (!root) return;
        const max = Math.max(0, root.scrollHeight - root.clientHeight);
        if (initialScrollRatio > 0 && max > 0) root.scrollTop = max * Math.min(1, Math.max(0, initialScrollRatio));
        else if (start > 0) pageRefs.current[start]?.scrollIntoView({ block: 'start' });
        else root.scrollTo(0, 0);
        if (tries++ < 8) setTimeout(apply, 90);
      };
      requestAnimationFrame(apply);
    }
  }, [pages]);  

  // A new chapter starts a new chain (the previous one's appended pages go away).
  // When the detail page merely follows the scroll (the chapter the reader has
  // already crossed into), the chain is left alone.
  const crossRef = useRef(null);
  useEffect(() => {
    if (crossRef.current != null && (currentChapter ?? 0) === crossRef.current) {
      crossRef.current = null;   // the parent just followed the scroll — keep the chain
      return;
    }
    crossRef.current = null;
    setChain([]);
    setChainEnd(false);
    chainBusy.current = false;
    chainFails.current = 0;
    setChainTick(0);
    setActiveGroup(0);
    setViewRow(0);
    pageRefs.current.length = pages.length;
    rowRefs.current.length = pages.length;
  }, [currentChapter, chapterNumber, pages.length]);

  // Vertical rows: this chapter's pages, then every chapter pulled in below it.
  const rows = useMemo(() => {
    const out = pages.map((src, i) => ({ src, group: 0, idx: i, number: '', lang: chapterLangCode }));
    chain.forEach((g, gi) => {
      g.pages.forEach((src, i) => out.push({ src, group: gi + 1, idx: i, number: g.number, lang: g.lang }));
    });
    return out;
  }, [pages, chain, chapterLangCode]);

  // Every row carries the language of the chapter it belongs to, so each page
  // is translated into the opposite language on its own.
  const pageTargets = useMemo(() => {
    const m = new Map();
    rows.forEach((r) => { m.set(r.src, targetLangFor(r.lang)); });
    return m;
  }, [rows]);

  // Progress + completion (last page reached)
  useEffect(() => {
    if (!pages.length) return;
    onPageChange?.(page, pages.length, scrollRatio());
    const lastVisible = paged ? (spreads[spreadIdx] || []).includes(pages.length - 1) : page >= pages.length - 1;
    if (lastVisible && !completedRef.current) { completedRef.current = true; onComplete?.(page); }
  }, [page, pages.length]);  

  const scrollRatio = () => {
    const root = scrollRef.current;
    if (!root) return 0;
    const max = Math.max(0, root.scrollHeight - root.clientHeight);
    return max > 0 ? Math.min(1, Math.max(0, root.scrollTop / max)) : 0;
  };

  // Save the exact offset while scrolling inside the current page, throttled
  // so a long webtoon chapter does not write localStorage every frame.
  useEffect(() => {
    if (paged || !pages.length) return undefined;
    const root = scrollRef.current;
    if (!root) return undefined;
    let last = 0;
    const onScroll = () => {
      const now = Date.now();
      if (now - last < 350) return;
      last = now;
      onPageChange?.(page, pages.length, scrollRatio());
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
  }, [paged, page, pages.length]);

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

  // Vertical mode: which chapter is on screen right now (0 = the opened one,
  // 1.. = chapters appended below). Drives the pill and the detail page, so
  // both always name the chapter being read, not the one that was entered.
  useEffect(() => {
    if (paged || !rows.length) return;
    const root = scrollRef.current;
    if (!root) return undefined;
    const pick = () => {
      const top = root.getBoundingClientRect().top + Math.min(140, root.clientHeight * 0.25);
      let best = 0, bestD = Infinity;
      rowRefs.current.forEach((el, i) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        const d = Math.abs(r.top - top);
        if (r.bottom > root.getBoundingClientRect().top && d < bestD) { bestD = d; best = i; }
      });
      const row = rows[best];
      if (!row) return;
      setViewRow(best);
      setActiveGroup(row.group || 0);
    };
    pick();
    // A fixed-cadence interval runs only while the user is actively
    // scrolling (as a fallback for momentum-scroll frames that don't always
    // fire 'scroll' events), instead of polling forever in the background —
    // that was costing a layout read ~2.5x/second for the whole time the
    // reader stayed open in vertical mode, scrolling or not.
    let pollId = null;
    let idleTimer = null;
    const stopPolling = () => { clearInterval(pollId); pollId = null; };
    const onScroll = () => {
      pick();
      if (!pollId) pollId = setInterval(pick, 400);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(stopPolling, 600);
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => { root.removeEventListener('scroll', onScroll); stopPolling(); clearTimeout(idleTimer); };
  }, [paged, rows]);

  // Tell the detail page when reading has crossed into another chapter.
  const lastGroup = useRef(0);
  useEffect(() => {
    if (!activeGroup) { lastGroup.current = 0; return; }
    if (activeGroup === lastGroup.current) return;
    lastGroup.current = activeGroup;
    const g = chain[activeGroup - 1];
    if (g?.listIndex != null) {
      crossRef.current = g.listIndex + 1;   // the detail page will pass this back as currentChapter
      onChapterChange?.(g.listIndex);
    }
  }, [activeGroup, chain, onChapterChange]);

  // Continuous scroll: when the bottom of what is loaded gets close, pull the
  // next chapter in and append it — no button, no chapter break. Stops only
  // when the series has no readable chapter left. Only when the reader is set
  // to continuous; the default is manual ‹ › chapter switching.
  useEffect(() => {
    if (!continuous || paged || !loadNextChapter || chainEnd) return undefined;
    const el = chainSentinel.current;
    if (!el) return undefined;
    const ob = new IntersectionObserver((entries) => {
      if (!entries.some(e => e.isIntersecting) || chainBusy.current) return;
      chainBusy.current = true;
      Promise.resolve(loadNextChapter())
        .then((res) => {
          if (res === null) { setChainEnd(true); chainFails.current = 0; return; }
          if (res?.pages?.length) { setChain(c => [...c, res]); chainFails.current = 0; return; }
          chainFails.current += 1;
          if (chainFails.current >= 3) setChainEnd(true);
          else setTimeout(() => setChainTick(t => t + 1), 1500);
        })
        .catch(() => {
          chainFails.current += 1;
          if (chainFails.current >= 3) setChainEnd(true);
          else setTimeout(() => setChainTick(t => t + 1), 1500);
        })
        .finally(() => { chainBusy.current = false; });
    }, { root: scrollRef.current, rootMargin: '1600px 0px', threshold: 0 });
    ob.observe(el);
    return () => ob.disconnect();
  }, [continuous, paged, loadNextChapter, chainEnd, chain.length, pages.length, chainTick]);

  // Hide the app's bottom bar while reading
  useEffect(() => {
    const nav = document.getElementById('zord-layout-nav');
    if (nav) nav.style.display = 'none';
    document.body.style.overflow = 'hidden';
    return () => { if (nav) nav.style.display = ''; document.body.style.overflow = ''; };
  }, []);

  // Fullscreen
  useEffect(() => {
    const on = () => setIsFull(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', on);
    // Start full screen automatically (needs a user gesture, so retry on the first tap)
    const enter = () => { try { if (!document.fullscreenElement) rootRef.current?.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {}); } catch { /* not allowed */ } };
    enter();
    const first = () => { enter(); };
    document.addEventListener('pointerup', first, { once: true });
    return () => { document.removeEventListener('pointerup', first); document.removeEventListener('fullscreenchange', on); try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* ignore */ } };
  }, []);
  const toggleFull = () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else rootRef.current?.requestFullscreen?.({ navigationUI: 'hide' });
    } catch { /* not allowed */ }
  };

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
    if (paged) { const i = spreads.findIndex(s => s.includes(p)); goSpread(i < 0 ? 0 : i); }
    else { setPage(p); pageRefs.current[p]?.scrollIntoView({ block: 'start' }); }
  };

  // Comix-style bottom scrub bar: a single press-or-drag track maps straight
  // to a page, instead of Comix's own plain slider-in-a-popup. RTL-aware
  // (the fill and the drag direction both flip for right-to-left reading),
  // live while reading (the fill tracks `page` even when nobody is touching
  // it), and the page-number bubble only appears while actually scrubbing,
  // so it doesn't sit in the way on every frame like a fixed label would.
  const scrubTrackRef = useRef(null);
  const scrubPageFromClientX = useCallback((clientX) => {
    const el = scrubTrackRef.current;
    if (!el || pages.length < 2) return 0;
    const r = el.getBoundingClientRect();
    let f = (clientX - r.left) / r.width;
    f = Math.max(0, Math.min(1, f));
    if (rtl) f = 1 - f;
    return Math.round(f * (pages.length - 1));
  }, [pages.length, rtl]);
  const onScrubDown = (e) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setScrubPage(scrubPageFromClientX(e.clientX));
  };
  const onScrubMove = (e) => {
    if (scrubPage === null) return;
    setScrubPage(scrubPageFromClientX(e.clientX));
  };
  const onScrubUp = () => {
    if (scrubPage === null) return;
    jumpTo(scrubPage);
    setScrubPage(null);
  };

  // Auto-scroll: smooth scroll in webtoon mode, page turn every 6 s when paged
  useEffect(() => {
    if (!auto || !pages.length) return;
    if (paged) {
      const t = setInterval(() => {
        if (atEnd) { setAuto(false); return; }
        next();
      }, 6000);
      return () => clearInterval(t);
    }
    let raf, last = performance.now(), carry = 0;
    const step = (now) => {
      const el = scrollRef.current;
      if (!el) return;
      carry += (scrollSpeed * (now - last)) / 1000;
      last = now;
      const px = Math.floor(carry);
      if (px >= 1) { el.scrollTop += px; carry -= px; }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { setAuto(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [auto, paged, scrollSpeed, pages.length, atEnd, next]);

  useEffect(() => {
    const h = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'Escape') { if (panel) setPanel(null); else onClose?.(); return; }
      if (e.key === 'l' || e.key === 'L') { toggleChapters(); return; }
      if (panel) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); (paged ? (rtl ? next : prev) : prev)(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); (paged ? (rtl ? prev : next) : next)(); }
      else if (e.key === 'ArrowDown' && paged) { e.preventDefault(); next(); }
      else if (e.key === 'ArrowUp' && paged) { e.preventDefault(); prev(); }
      else if (e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
      else if (e.key === 'PageUp') { e.preventDefault(); prev(); }
      else if (e.key === 'Home') jumpTo(0);
      else if (e.key === 'End') jumpTo(pages.length - 1);
      else if (e.key === 'f' || e.key === 'F') toggleFull();
      else if (e.key === 'a' || e.key === 'A') setAuto(v => !v);
      else if (e.key === '[' && onPrevChapter) onPrevChapter();
      else if (e.key === ']' && onNextChapter) onNextChapter();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [paged, rtl, next, prev, onClose, panel, pages.length, onPrevChapter, onNextChapter, toggleChapters]);

  // ── Zoom: pinch, Ctrl+wheel, buttons; drag to pan when zoomed ─────────────
  const pointers = useRef(new Map());
  const pinch = useRef(null);
  const pan = useRef(null);
  const tapStart = useRef(null);
  const stripTap = useRef(null);
  const clampZoom = (z) => ({ ...z, s: Math.max(1, Math.min(4, z.s)) });

  // Webtoon zoom = strip width as a share of the screen (fit = min(screen, 800px)).
  const [vz, setVz] = useState(() => { const v = Number(pref('zord_reader_vzoom', '1')); return v >= 0.4 && v <= 3 ? v : 1; });
  const stripPinch = useRef(null);
  const changeStrip = (f) => setVz(z => { const v = Math.max(0.4, Math.min(3, Math.round(z * f * 100) / 100)); setPref('zord_reader_vzoom', v); return v; });

  const zoomBy = (f) => {
    if (paged) setZoom(z => clampZoom({ ...z, s: z.s * f, ...(z.s * f <= 1 ? { x: 0, y: 0 } : {}) }));
    else changeStrip(f);
  };
  const zoomPct = Math.round((paged ? zoom.s : vz) * 100);
  const cycleFit = () => {
    if (paged) setFit(fit === 'width' ? 'height' : fit === 'height' ? 'original' : 'width');
    else { setVz(1); setPref('zord_reader_vzoom', 1); }
  };

  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target?.closest?.('button,a,input,textarea,select,[role="button"]')) return;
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
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    // Double tap anywhere toggles every HUD control. A single tap keeps the
    // page-turn zones, but is delayed until the double-tap window expires.
    if (zoom.s > 1 || (x > 0.3 && x < 0.7)) { registerTap(); return; }
    const leftSide = x <= 0.3;
    registerTap(() => { if (rtl ? leftSide : !leftSide) next(); else prev(); });
  };
  const onStripDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch' && !e.isPrimary) { stripTap.current = null; return; }
    if (e.target?.closest?.('button,a,input,textarea,select,[role="button"]')) return;
    stripTap.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const onStripUp = (e) => {
    const t = stripTap.current;
    stripTap.current = null;
    if (!t || Math.abs(e.clientX - t.x) > 10 || Math.abs(e.clientY - t.y) > 10 || Date.now() - t.t > 400) return;
    registerTap();
  };
  const onWheel = (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.12 : 0.89);
  };
  const onStripWheel = (e) => {
    if (auto && !e.ctrlKey) setAuto(false);
    if (!e.ctrlKey) return;
    e.preventDefault();
    changeStrip(e.deltaY < 0 ? 1.1 : 0.9);
  };

  const filter = `brightness(${bright}) sepia(${warmth}) saturate(${1 + warmth * 0.3}) hue-rotate(-${warmth * 12}deg)`;
  const fitStyle = (count) => {
    if (fit === 'original') return { maxWidth: 'none', maxHeight: 'none' };
    if (fit === 'height') return { height: '100dvh', width: 'auto', maxWidth: `${100 / count}vw`, objectFit: 'contain' };
    return { width: `${100 / count}vw`, maxWidth: count === 1 ? '1000px' : '50vw', height: 'auto' };
  };

  const credit = attribution
    ? [attribution.source, attribution.group ? t('mangaReader.translationCreditPrefix', { group: attribution.group }) : null].filter(Boolean).join(' • ')
    : null;

  const visiblePages = paged ? (spreads[spreadIdx] || []) : [page];
  const pageLabel = paged && visiblePages.length > 1 ? `${visiblePages[0] + 1}-${visiblePages[1] + 1}` : `${page + 1}`;

  // Vertical mode windowing: pages far from where the reader actually is stay
  // as a cheap placeholder instead of a mounted <img>. The chapter that was
  // opened (group 0) uses `page` — tracked precisely per-page by the
  // IntersectionObserver below. Chapters pulled in by continuous scroll
  // (group > 0) have no such per-page tracker, so they fall back to the
  // scroll-tracked `viewRow` (the flattened row index) instead — without this,
  // every page of every appended chapter stayed mounted as a real image for
  // as long as the reader kept scrolling, which only grows more expensive the
  // longer a continuous-reading session runs.
  const rowFar = (r, idx) => (r.group === 0 ? Math.abs(r.idx - page) : Math.abs(idx - viewRow)) > 6;

  // ── Smart translation ─────────────────────────────────────────────────────
  // Each page is translated once (server + device + shared cache) and redrawn
  // exactly where the original lettering sits — same bubble, same ink, same
  // weight — in the opposite of the chapter's own language (AR ⇄ EN).
  const trLangOf = (src) => pageTargets.get(src) || 'ar';
  const trFor = (src) => (showTr && src ? trMap[`${src}|${trLangOf(src)}`] : null);
  const trLoading = (src) => !!(src && trBusy[`${src}|${trLangOf(src)}`]);
  useEffect(() => { trMapRef.current = trMap; }, [trMap]);

  // App switch: stop firing translation requests while the tab is in the
  // background (the OS may freeze the WebView and leave the queue hanging).
  // Coming back simply re-runs the window below, so nothing is lost.
  const [awake, setAwake] = useState(() => (typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'));
  useEffect(() => {
    const onVis = () => setAwake(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pageshow', onVis); };
  }, []);

  const requestTr = useCallback((src) => {
    if (!src || !isTranslatablePage(src)) return;
    const lang = pageTargets.get(src) || 'ar';
    const k = `${src}|${lang}`;
    if (trMapRef.current[k] || trReq.current.has(k)) return;
    trReq.current.add(k);
    setTrBusy(b => ({ ...b, [k]: true }));
    getPageTranslation(src, lang).then((res) => {
      trReq.current.delete(k);
      setTrBusy(b => { const n = { ...b }; delete n[k]; return n; });
      if (res?.bubbles) setTrMap(m => ({ ...m, [k]: res.bubbles }));
      else if (res?.error && res.error !== 'unsupported' && res.error !== 'unavailable') setTrErr(translationErrorMessage(res.error));
    });
  }, [pageTargets]);

  // Pages about to be read: the ones on screen plus the next few.
  const wantedPages = useMemo(() => {
    if (paged) return visiblePages.map(i => pages[i]).filter(Boolean);
    const start = Math.max(0, viewRow - 1);
    return rows.slice(start, start + 5).map(r => r.src);
  }, [paged, visiblePages, pages, rows, viewRow]);

  useEffect(() => {
    if (!pages.length || !showTr || !awake) return;
    wantedPages.forEach((src) => {
      if (!src || !isTranslatablePage(src)) return;
      const lang = pageTargets.get(src) || 'ar';
      const k = `${src}|${lang}`;
      const dev = cachedPageTranslation(src, lang);
      if (dev) {
        if (!trMapRef.current[k] && !trReq.current.has(k)) {
          setTrMap(m => (m[k] ? m : { ...m, [k]: dev }));
        }
        return;
      }
      requestTr(src);
    });
  }, [wantedPages, pageTargets, pages.length, requestTr, showTr, awake]);

  const showTools = ui || !!panel;
  const preparing = !!error && /قيد التجهيز/.test(String(error));
  const reportedErrorRef = useRef('');
  useEffect(() => {
    if (!error || preparing || reportedErrorRef.current === error) return;
    reportedErrorRef.current = error;
    reportError({
      details: error,
      source: 'MangaReader',
      notify: false,
      severity: 'warning',
      context: { workId: malId || workKey, chapter: currentChapter, chapterNumber },
    }).catch(() => {});
  }, [error, preparing, malId, workKey, currentChapter, chapterNumber]);
  const toolsFade = showTools ? 'opacity-100' : 'opacity-0 pointer-events-none';

  // ── Floating chapter pill (‹ الفصل 80 / 82 ›) ────────────────────────────
  // While scrolling, the pill always names the chapter actually on screen.
  const pillNumber = activeGroup > 0 && chain[activeGroup - 1]
    ? chain[activeGroup - 1].number
    : (chapterNumber || '');
  const pill = (
    <div className={`absolute z-30 right-3 flex items-center h-10 rounded-xl overflow-hidden transition-opacity ${glass} ${toolsFade}`}
      style={{ top: 'calc(var(--safe-top, 0px) + 12px)' }} dir={dir}>
      <button onClick={(e) => { e.stopPropagation(); onPrevChapter?.(); }} disabled={!onPrevChapter} aria-label={t('mangaReader.prevChapter')}
        className="w-9 h-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/[0.06] active:scale-90 transition-transform disabled:opacity-25"><ChevronRight size={17} /></button>
      <button onClick={(e) => { e.stopPropagation(); if (chapters?.length) toggleChapters(); }}
        className="px-2.5 h-full flex items-center gap-1 text-[12.5px] font-bold text-white tabular-nums hover:bg-white/[0.06]">
        {t('mangaReader.chapterNumber', { n: pillNumber || currentChapter || '' })}
        {lastChapterNumber ? <span className="text-white/40 font-medium">/ {lastChapterNumber}</span> : null}
      </button>
      <button onClick={(e) => { e.stopPropagation(); onNextChapter?.(); }} disabled={!onNextChapter} aria-label={t('mangaReader.nextChapter')}
        className="w-9 h-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/[0.06] active:scale-90 transition-transform disabled:opacity-25"><ChevronLeft size={17} /></button>
    </div>
  );

  // ── Vertical tool rail ───────────────────────────────────────────────────
  const canTranslate = pages.some(isTranslatablePage);
  // No version exists in the account's preferred language: this chapter came
  // from a source in the other language. Say so plainly — with a note about
  // automatic translation when it's actually available for this source.
  const effectiveChapterLang = chapterLang === 'ar' || chapterLang === 'en' ? chapterLang : lang;
  const langMismatch = !!chapterLangCode && chapterLangCode !== effectiveChapterLang
    && (effectiveChapterLang === 'ar' || effectiveChapterLang === 'en');
  const mismatchNote = langMismatch
    ? (canTranslate
      ? (effectiveChapterLang === 'ar' ? t('mangaReader.mismatchArTranslated') : t('mangaReader.mismatchEnTranslated'))
      : (effectiveChapterLang === 'ar' ? t('mangaReader.mismatchArNoTranslation') : t('mangaReader.mismatchEnNoTranslation')))
    : null;

  // ── Language-mismatch notice (no chapter in the account's language) ──────
  const mismatchBanner = mismatchNote && (
    <div className={`absolute z-30 left-3 right-3 max-w-md mx-auto flex items-center gap-1.5 h-8 px-3 rounded-lg transition-opacity ${glass} ${toolsFade}`}
      style={{ top: 'calc(var(--safe-top, 0px) + 56px)' }} dir="auto">
      <Languages size={12} className="flex-shrink-0 text-white/55" />
      <p className="text-[10.5px] font-bold text-white/70 truncate">{mismatchNote}</p>
    </div>
  );

  // ── Non-story pages skipped (credit / promo cards) ────────────────────────
  const trimNotice = trimCount > 0 && trimNoticeOn && (
    <div className={`absolute z-30 left-3 right-3 max-w-md mx-auto flex items-center gap-1.5 h-8 px-3 rounded-lg transition-opacity ${glass} ${toolsFade}`}
      style={{ top: `calc(var(--safe-top, 0px) + ${mismatchNote ? 92 : 56}px)` }} dir={dir}>
      <Sparkles size={12} className="flex-shrink-0 text-white/55" />
      <p className="flex-1 min-w-0 text-[10.5px] font-bold text-white/70 truncate">
        {t('mangaReader.skippedPagesNotice', { n: trimCount, noun: trimCount === 1 ? t('mangaReader.promoPageSingular') : t('mangaReader.promoPagePlural') })}
      </p>
      <button onClick={(e) => { e.stopPropagation(); setTrimNoticeOn(false); }} aria-label={t('mangaReader.hide')} className="flex-shrink-0 text-white/40 hover:text-white/70">
        <X size={12} />
      </button>
    </div>
  );
  const rail = (
    <div className={`absolute z-30 right-3 flex flex-col p-1 rounded-xl transition-opacity ${glass} ${toolsFade}`}
      style={{ top: 'calc(var(--safe-top, 0px) + 60px)' }}>
      <RailBtn icon={BookOpen} label={t('mangaReader.workPage')} onClick={onClose} />
      <RailBtn icon={PictureInPicture2} label={t('miniScreen.openReader')} onClick={() => {
        const ok = openMiniReader({
          pages,
          initialPage: page,
          title: chapterNumber ? t('mangaReader.chapterNumber', { n: chapterNumber }) : t('miniScreen.readerTitle'),
          subtitle: t('miniScreen.readerSubtitle'),
          chapterLabel: chapterNumber ? t('mangaReader.chapterNumber', { n: chapterNumber }) : '',
          onPageChange,
        });
        if (ok) onClose?.();
      }} />
      {chapters?.length ? <RailBtn icon={List} label={t('mangaReader.chaptersList')} onClick={toggleChapters} active={panel === 'chapters'} /> : null}
      <RailBtn icon={isFull ? Minimize2 : Maximize2} label={t('mangaReader.fullscreen')} onClick={toggleFull} />
      <RailBtn icon={auto ? Pause : Play} label={t('mangaReader.autoScroll')} onClick={() => setAuto(v => !v)} active={auto} />
      <RailBtn icon={ArrowUp} label={t('mangaReader.backToTop')} onClick={() => {
        if (paged) { setPage(0); setAtEnd(false); }
        else scrollRef.current?.scrollTo?.({ top: 0, behavior: 'smooth' });
      }} />
      {canTranslate && (
        <RailBtn icon={Languages} label={showTr ? t('mangaReader.showOriginal') : t('mangaReader.showTranslation')} onClick={toggleTrView} active={showTr} />
      )}
      <RailBtn icon={Settings} label={t('mangaReader.settings')} onClick={() => setPanel('settings')} active={panel === 'settings'} />
    </div>
  );

  // ── Zoom control (bottom corner) ─────────────────────────────────────────
  const zoomCtl = pages.length > 0 && (
    <div className={`absolute z-30 right-3 flex items-center h-10 rounded-xl ${glass} transition-opacity ${toolsFade}`}
      style={{ bottom: 'calc(var(--safe-bottom, 0px) + 12px)' }} dir="ltr" onClick={(e) => e.stopPropagation()}>
      <button onClick={cycleFit} aria-label={t('mangaReader.fitAria')} title={paged ? (fit === 'width' ? t('mangaReader.fitWidth') : fit === 'height' ? t('mangaReader.fitHeight') : t('mangaReader.fitOriginal')) : t('mangaReader.fitFull')}
        className="w-10 h-full flex items-center justify-center text-white/75 hover:text-white border-r border-white/[0.07]">
        {paged && fit === 'height' ? <MoveVertical size={16} /> : paged && fit === 'original' ? <Expand size={15} /> : <MoveHorizontal size={16} />}
      </button>
      <button onClick={() => zoomBy(0.8)} aria-label={t('mangaReader.zoomOut')} className="w-10 h-full flex items-center justify-center text-white/75 hover:text-white active:scale-90 transition-transform"><Minus size={15} /></button>
      <span className="w-12 text-center text-[11.5px] font-bold text-white/85 tabular-nums">{zoomPct}%</span>
      <button onClick={() => zoomBy(1.25)} aria-label={t('mangaReader.zoomIn')} className="w-10 h-full flex items-center justify-center text-white/75 hover:text-white active:scale-90 transition-transform"><Plus size={15} /></button>
    </div>
  );

  // ── Thin page rail along the right edge (tap a segment to jump) ──────────
  const pageRail = pages.length > 1 && (
    <div className={`absolute z-20 left-0 w-3.5 hidden sm:flex flex-col transition-opacity ${toolsFade}`}
      style={{ top: '50%', transform: 'translateY(-50%)', height: `min(82%, ${Math.max(18, pages.length * 15)}px)` }}
      onClick={(e) => e.stopPropagation()}>
      {pages.map((_, i) => {
        const on = visiblePages.includes(i);
        const done = i < page;
        return (
          <button key={i} onClick={() => jumpTo(i)} aria-label={t('mangaReader.pageAria', { n: i + 1 })} title={`${i + 1}`}
            className="flex-1 min-h-[3px] w-full flex items-center justify-start pl-0.5 group">
            <span className="block h-[calc(100%-2px)] rounded-full transition-all group-hover:w-2.5"
              style={{ width: on ? 8 : 4, background: on ? ACCENT : done ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.15)' }} />
          </button>
        );
      })}
    </div>
  );

  // Page scrubber (bottom bar, full width, sits above the zoom control so
  // the two never overlap). Shows the live reading position as a filled
  // track at all times; press or drag anywhere on it to jump straight to
  // that page, with a floating "N / total" bubble that only shows up while
  // a finger or pointer is actually on the bar.
  const scrubDisplay = scrubPage ?? page;
  const scrubFrac = pages.length > 1 ? scrubDisplay / (pages.length - 1) : 0;
  // The bar is anchored to the reading side below (right for RTL), so the
  // fraction itself must not be flipped as well.
  const scrubPct = scrubFrac * 100;
  const pageScrubber = pages.length > 0 && (
    <div className={`absolute z-20 left-4 right-4 transition-opacity ${toolsFade}`}
      style={{ bottom: 'calc(var(--safe-bottom, 0px) + 62px)' }}
      onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-center mb-1.5 h-6">
        <span dir="ltr" className={`px-2.5 py-1 rounded-full tabular-nums transition-all ${glass} ${
          scrubPage !== null ? 'text-[11px] font-black text-white scale-105' : 'text-[10px] font-bold text-white/70'
        }`}>
          {scrubPage !== null ? `${scrubPage + 1} / ${pages.length}` : `${pageLabel} / ${pages.length}`}
        </span>
      </div>
      {pages.length > 1 && (
        <div ref={scrubTrackRef}
          className="relative h-7 flex items-center touch-none cursor-pointer"
          onPointerDown={onScrubDown} onPointerMove={onScrubMove} onPointerUp={onScrubUp} onPointerCancel={onScrubUp}>
          <div className="absolute inset-x-0 h-1 rounded-full bg-white/15" />
          <div className="absolute h-1 rounded-full transition-[width] duration-100 ease-out"
            style={{ background: ACCENT, ...(rtl ? { right: 0, width: `${scrubPct}%` } : { left: 0, width: `${scrubPct}%` }) }} />
          <div className="absolute w-3.5 h-3.5 rounded-full transition-[left,right] duration-100 ease-out"
            style={{ background: ACCENT, boxShadow: '0 0 0 3px rgba(0,0,0,0.3)', [rtl ? 'right' : 'left']: `calc(${scrubPct}% - 7px)` }} />
        </div>
      )}
    </div>
  );

  const endCard = (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center" dir={dir}>
      <CheckCircle2 size={40} style={{ color: ACCENT }} />
      <p className={`text-base font-black ${light ? 'text-black' : 'text-white'}`}>{t('mangaReader.endOfChapter')}</p>
      {onNextChapter ? (
        <>
          <p className={`text-xs ${light ? 'text-black/60' : 'text-white/60'}`}>{nextLabel ? t('mangaReader.nextIsLabel', { label: nextLabel }) : t('mangaReader.nextChapterReady')}</p>
          <button onClick={(e) => { e.stopPropagation(); onNextChapter(); }} className="px-6 h-11 rounded-xl text-white font-black text-sm" style={{ background: ACCENT }}>{t('mangaReader.nextChapter')}</button>
        </>
      ) : (
        <p className={`text-xs ${light ? 'text-black/60' : 'text-white/60'}`}>{t('mangaReader.lastChapterAvailable')}</p>
      )}
      {paged && <button onClick={(e) => { e.stopPropagation(); setAtEnd(false); }} className={`text-xs font-bold ${light ? 'text-black/50' : 'text-white/50'}`}>{t('mangaReader.backToLastPage')}</button>}
      {credit && (
        attribution?.url
          ? <a href={attribution.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={`mt-2 text-[10.5px] ${light ? 'text-black/45' : 'text-white/40'} hover:underline`}>{credit}</a>
          : <p className={`mt-2 text-[10.5px] ${light ? 'text-black/45' : 'text-white/40'}`}>{credit}</p>
      )}
    </div>
  );

  // ── Panels ───────────────────────────────────────────────────────────────
  const chapterPanel = panel === 'chapters' && chapters?.length > 0 && (() => {
    const q = chQuery.trim().toLowerCase();
    const list = (chDesc ? [...chapters].reverse() : chapters)
      .filter(c => !q || String(c.number).startsWith(q) || (c.title || '').toLowerCase().includes(q));
    return (
      <Modal title={t('mangaReader.chapters')} onClose={() => setPanel(null)}>
        <div className="flex items-center gap-1.5 mb-3">
          <label className="flex-1 min-w-0 flex items-center gap-2 h-9 px-3 rounded-lg bg-white/[0.06] border border-white/[0.07]">
            <Search size={13} className="text-white/50" />
            <input value={chQuery} onChange={e => setChQuery(e.target.value)} placeholder={t('mangaReader.chapterNumPlaceholder')}
              className="flex-1 min-w-0 bg-transparent outline-none text-xs text-white placeholder:text-white/40" />
          </label>
          <button onClick={() => setChDesc(v => !v)} className="flex items-center gap-1 h-9 px-3 rounded-lg bg-white/[0.06] border border-white/[0.07] text-white/80 text-[11px] font-bold">
            <ArrowUpDown size={12} /> {chDesc ? t('mangaReader.newest') : t('mangaReader.oldest')}
          </button>
        </div>
        <div className="flex flex-col gap-1">
          {list.slice(0, 400).map(c => {
            const cur = c.key === ((activeChapterIndex ?? currentChapter) - 1);
            return (
              <button key={c.key} ref={cur ? (el) => el?.scrollIntoView({ block: 'center' }) : undefined}
                onClick={() => { setPanel(null); onSelectChapter?.(c.key); }}
                className={`flex items-center gap-3 h-11 px-3 rounded-lg text-right transition-colors ${cur ? 'text-white' : 'text-white/85 hover:bg-white/[0.06]'}`}
                style={cur ? { background: `${ACCENT}33`, boxShadow: `inset 0 0 0 1px ${ACCENT}88` } : undefined}>
                <span className="flex-shrink-0 text-[12.5px] font-black tabular-nums">{t('mangaReader.chapterNumber', { n: c.number })}</span>
                <span className="flex-1 min-w-0 truncate text-[11.5px] text-white/55" dir="auto">{c.title}</span>
                {c.external && <ExternalLink size={12} className="flex-shrink-0 text-white/35" />}
              </button>
            );
          })}
          {list.length === 0 && <p className="text-center text-xs text-white/50 py-6">{t('mangaReader.noResults')}</p>}
        </div>
      </Modal>
    );
  })();

  const resetReaderSettings = () => {
    setMode('vertical'); setSpread('single'); setFit('width'); setGap(0);
    setBright(1); setWarmth(0); setBg('#000000'); setScrollSpeed(80);
    setSkipNon(true); setCrop(true); setContinuous(false); setPlate(false);
  };

  const settingsPanel = panel === 'settings' && (
    <Modal title={t('mangaReader.readerSettingsTitle')} onClose={() => setPanel(null)}>
      <div className="space-y-4">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-white/80 text-[11.5px] font-bold">{t('mangaReader.currentMode')}</p>
            <button onClick={resetReaderSettings} className="text-[10.5px] font-bold text-white/45 hover:text-white/80">{t('mangaReader.resetSettings')}</button>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[9.5px] text-white/65">{mode === 'vertical' ? t('mangaReader.modeWebtoon') : mode === 'rtl' ? t('mangaReader.modeRtl') : t('mangaReader.modeLtr')}</span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[9.5px] text-white/65">{chapterLang === 'ar' ? t('mangaReader.langArFirst') : chapterLang === 'en' ? t('mangaReader.langEnFirst') : t('mangaReader.autoLang')}</span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[9.5px] text-white/65">{continuous ? t('mangaReader.continuousChapters') : t('mangaReader.singleChapter')}</span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[9.5px] text-white/65">{t('mangaReader.brightnessPct', { pct: Math.round(bright * 100) })}</span>
          </div>
        </div>
        <p className="text-[10px] font-black uppercase tracking-wide text-white/30">{t('mangaReader.readingNav')}</p>
        <div>
          <p className="text-white/55 text-[11px] font-bold mb-1.5">{t('mangaReader.readingMethod')}</p>
          <Seg value={mode} onChange={setMode} options={[['rtl', t('mangaReader.modeRtl'), BookOpen], ['ltr', t('mangaReader.modeLtr'), BookOpen], ['vertical', t('mangaReader.modeWebtoon'), Rows3]]} />
        </div>
        <label className="flex items-center justify-between gap-3 text-[12px] font-bold text-white/85">
          {t('mangaReader.skipIntroOutroAuto')}
          <input type="checkbox" checked={skipNon} onChange={(e) => setSkipNon(e.target.checked)} style={{ accentColor: ACCENT }} className="w-5 h-5" />
        </label>
        <label className="flex items-center justify-between gap-3 text-[12px] font-bold text-white/85">
          {t('mangaReader.autoCropMargins')}
          <input type="checkbox" checked={cropOn} onChange={(e) => setCrop(e.target.checked)} style={{ accentColor: ACCENT }} className="w-5 h-5" />
        </label>
        <p className="text-[10px] font-black uppercase tracking-wide text-white/30">{t('mangaReader.display')}</p>
        {paged ? (
          <>
            <div>
              <p className="text-white/55 text-[11px] font-bold mb-1.5">{t('mangaReader.pageDisplay')}</p>
              <Seg value={spread} onChange={setSpread} options={[['single', t('mangaReader.singlePage'), Square], ['double', t('mangaReader.doublePage'), Columns2]]} />
            </div>
            <div>
              <p className="text-white/55 text-[11px] font-bold mb-1.5">{t('mangaReader.imageFit')}</p>
              <Seg value={fit} onChange={setFit} options={[['width', t('mangaReader.widthLabel'), MoveHorizontal], ['height', t('mangaReader.heightLabel'), MoveVertical], ['original', t('mangaReader.originalLabel'), Expand]]} />
            </div>
          </>
        ) : (
          <div>
            <p className="text-white/55 text-[11px] font-bold mb-1.5">{t('mangaReader.pageGap', { n: gap })}</p>
            <input type="range" min={0} max={48} step={2} value={gap} onChange={e => setGap(Number(e.target.value))} className="w-full" style={{ accentColor: ACCENT }} />
          </div>
        )}
        <p className="text-[10px] font-black uppercase tracking-wide text-white/30">{t('mangaReader.languageAndTranslation')}</p>
        {onChapterLangChange && (
          <div>
            <p className="text-white/55 text-[11px] font-bold mb-1.5 flex items-center gap-1"><Languages size={11} /> {t('mangaReader.chaptersLanguage')}</p>
            <Seg value={chapterLang || 'auto'} onChange={onChapterLangChange} options={[['auto', t('mangaReader.autoOption')], ['ar', t('mangaReader.arabic')], ['en', t('mangaReader.english')]]} />
            <p className="text-white/35 text-[10px] mt-1">{t('mangaReader.chapterLangDefaultNote')}</p>
          </div>
        )}
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-white/85 text-[11.5px] font-bold flex items-center gap-1"><Languages size={12} /> {t('mangaReader.autoTranslation')}</p>
            <span className="h-5 px-2 rounded-full text-[9.5px] font-bold flex items-center text-white" style={{ background: ACCENT }}>{t('mangaReader.enabled')}</span>
          </div>
          <p className="text-white/45 text-[10px] leading-relaxed mt-1.5">
            {t('mangaReader.autoTranslationDesc')}
          </p>
          <label className="mt-2.5 flex items-center justify-between gap-3 text-[11px] font-bold text-white/80">
            {t('mangaReader.darkPlateBehindText')}
            <input type="checkbox" checked={plate} onChange={(e) => setPlate(e.target.checked)} style={{ accentColor: ACCENT }} className="w-4.5 h-4.5" />
          </label>
          <p className="text-white/35 text-[10px] leading-relaxed mt-1">
            {t('mangaReader.darkPlateDesc')}
          </p>
          {trErr && <p className="text-orange-300/85 text-[10px] leading-relaxed mt-1.5">{trErr}</p>}
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <label className="flex items-center justify-between gap-3 text-[11.5px] font-bold text-white/85">
            {t('mangaReader.continuousScroll')}
            <input type="checkbox" checked={continuous} onChange={(e) => setContinuous(e.target.checked)} style={{ accentColor: ACCENT }} className="w-5 h-5" />
          </label>
          <p className="text-white/40 text-[10px] leading-relaxed mt-1">
            {t('mangaReader.continuousScrollDesc')}
          </p>
        </div>
        <p className="text-[10px] font-black uppercase tracking-wide text-white/30">{t('mangaReader.scrollingAndEffects')}</p>
        <div>
          <p className="text-white/55 text-[11px] font-bold mb-1.5">{t('mangaReader.autoScrollSpeed')}</p>
          <Seg value={scrollSpeed} onChange={setScrollSpeed} options={SCROLL_SPEEDS.map(s => [s.v, t(`mangaReader.speed.${s.key}`)])} />
        </div>
        <div>
          <p className="text-white/55 text-[11px] font-bold mb-1.5 flex items-center gap-1"><Sun size={11} /> {t('mangaReader.brightnessLabel', { pct: Math.round(bright * 100) })}</p>
          <input type="range" min={0.3} max={1} step={0.05} value={bright} onChange={e => setBright(Number(e.target.value))} className="w-full" style={{ accentColor: ACCENT }} />
        </div>
        <div>
          <p className="text-white/55 text-[11px] font-bold mb-1.5 flex items-center gap-1"><Flame size={11} /> {t('mangaReader.warmthLabel', { pct: Math.round(warmth * 100) })}</p>
          <input type="range" min={0} max={0.6} step={0.05} value={warmth} onChange={e => setWarmth(Number(e.target.value))} className="w-full" style={{ accentColor: ACCENT }} />
        </div>
        <div>
          <p className="text-white/55 text-[11px] font-bold mb-1.5">{t('mangaReader.background')}</p>
          <div className="flex gap-1.5">
            {BACKGROUNDS.map(b => (
              <button key={b.value} onClick={() => setBg(b.value)}
                className="flex-1 h-9 rounded-lg text-[11px] font-bold border-2"
                style={{ background: b.value, color: b.value === '#f2f2f2' ? '#111' : '#fff', borderColor: bg === b.value ? ACCENT : 'rgba(255,255,255,0.1)' }}>{t(`mangaReader.bg.${b.key}`)}</button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );

  const trSheetModal = trSheet && (
    <Modal title={trSheet.lang === 'en' ? 'English translation' : 'الترجمة العربية'} onClose={() => setTrSheet(null)}>
      <p className="text-white text-[13px] leading-relaxed mb-3" dir={trSheet.lang === 'en' ? 'ltr' : 'rtl'}>{trSheet.text}</p>
      {trSheet.original && trSheet.original !== trSheet.text && (
        <p className="text-white/45 text-[11px] leading-relaxed whitespace-pre-wrap" dir="auto">{trSheet.original}</p>
      )}
    </Modal>
  );

  const tools = (
    <>
      {pill}
      {mismatchBanner}
      {trimNotice}
      {rail}
      {zoomCtl}
      {pageRail}
      {pageScrubber}
      {chapterPanel}
      {settingsPanel}
      {trSheetModal}
    </>
  );

  let body;
  if (loading) {
    body = (
      <div className="absolute inset-0 flex items-center justify-center">
        <Loader2 size={34} className="animate-spin" style={{ color: ACCENT }} />
      </div>
    );
  } else if (error || !pages.length) {
    body = (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
        {preparing
          ? <span className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: `${ACCENT}22` }}><Hourglass size={28} style={{ color: ACCENT }} /></span>
          : <AlertCircle size={34} className="text-orange-400" />}
        <p className={`text-base font-black ${light ? 'text-black/85' : 'text-white/90'}`}>{error || t('mangaReader.noPagesInChapter')}</p>
        {!preparing && (
          <ErrorDetails
            details={error || t('mangaReader.noPagesInChapter')}
            context={{ source: 'MangaReader', workId: malId || workKey, chapter: currentChapter, chapterNumber }}
            compact
            light={light}
            className="max-w-sm"
          />
        )}
        {preparing && <p className={`text-xs max-w-xs ${light ? 'text-black/50' : 'text-white/50'}`}>{t('mangaReader.chapterPreparingHint')}</p>}
        {externalUrl && !preparing && (
          <p className={`text-xs max-w-xs ${light ? 'text-black/50' : 'text-white/50'}`}>{t('mangaReader.officialPublisherNote')}</p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {externalUrl && (
            <a href={externalUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-4 h-9 rounded-lg text-white text-xs font-bold" style={{ background: ACCENT }}>
              <ExternalLink size={13} /> {t('mangaReader.readOnOfficialPlatform')}
            </a>
          )}
          {onRetry && !preparing && !externalUrl && (
            <AutoRetry
              id={`reader:${chapterNumber}:${currentChapter}:${error || 'load'}`}
              onRetry={onRetry}
              reason={error || t('autoRetry.reasonSource')}
              maxAttempts={3}
              className="text-left max-w-sm"
            />
          )}
          {onNextChapter && <button onClick={onNextChapter} className="px-4 h-9 rounded-lg bg-white/10 text-white text-xs font-bold">{t('mangaReader.nextChapter')}</button>}
        </div>
      </div>
    );
  } else if (!paged) {
    body = (
      <div ref={scrollRef} data-no-drag className="absolute inset-0 overflow-y-auto overflow-x-auto overscroll-contain" style={{ touchAction: 'pan-y' }}
        onPointerDown={onStripDown}
        onPointerUp={onStripUp}
        onPointerCancel={() => { stripTap.current = null; }}
        onWheel={onStripWheel}
        onTouchStart={(e) => {
          if (auto) setAuto(false);
          if (e.touches.length === 2) {
            const [a, b] = e.touches;
            stripPinch.current = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: vz };
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length !== 2 || !stripPinch.current) return;
          const [a, b] = e.touches;
          const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          const v = Math.max(0.4, Math.min(3, Math.round(stripPinch.current.z * (d / stripPinch.current.d) * 100) / 100));
          setVz(v);
        }}
        onTouchEnd={() => { if (stripPinch.current) { setPref('zord_reader_vzoom', vz); stripPinch.current = null; } }}>
        <div className="mx-auto" style={{ width: `calc(min(100vw, 800px) * ${vz})`, maxWidth: vz > 1 ? 'none' : '100%', filter }}>
          {rows.map((r, idx) => (
            <div key={`${r.group}-${r.idx}-${r.src}`}
              data-idx={r.group === 0 ? r.idx : undefined}
              ref={el => {
                rowRefs.current[idx] = el;
                if (r.group === 0) pageRefs.current[r.idx] = el;
              }}
              className="w-full"
              style={{ marginBottom: idx < rows.length - 1 ? gap : 0, minHeight: rowFar(r, idx) ? '60vh' : undefined }}>
              {r.group > 0 && r.idx === 0 && (
                <div className={`flex items-center gap-2 py-4 px-5 text-[11px] font-black ${light ? 'text-black/55' : 'text-white/65'}`} dir={dir}>
                  <span className={`flex-1 h-px ${light ? 'bg-black/10' : 'bg-white/10'}`} />
                  {t('mangaReader.chapterNumber', { n: r.number })}
                  <span className={`flex-1 h-px ${light ? 'bg-black/10' : 'bg-white/10'}`} />
                </div>
              )}
              {!rowFar(r, idx)
                ? (
                  <div className="relative">
                    <PageImg src={r.src} alt={t('mangaReader.pageAria', { n: r.idx + 1 })} className="w-full h-auto block" eager={idx < 3} light={light} crop={cropOn && !paged && !trFor(r.src)} />
                    {trFor(r.src) && <TranslatedLayer src={r.src} bubbles={trFor(r.src)} lang={trLangOf(r.src)} plate={plate} onOpen={(b) => setTrSheet({ ...b, lang: trLangOf(r.src) })} />}
                    {showTr && !trFor(r.src) && trLoading(r.src) && (
                      <span className={`absolute top-2 left-2 w-5 h-5 rounded-full border-2 border-t-transparent animate-spin ${light ? 'border-black/20' : 'border-white/25'}`} />
                    )}
                  </div>
                )
                : <div className={`w-full h-[60vh] flex items-center justify-center text-xs ${light ? 'text-black/20' : 'text-white/20'}`}>{r.idx + 1}</div>}
            </div>
          ))}
        </div>
        {(!continuous || !loadNextChapter || chainEnd) ? endCard : (
          <div className={`flex items-center justify-center gap-2 py-9 text-[11px] font-bold ${light ? 'text-black/45' : 'text-white/45'}`}>
            <Loader2 size={14} className="animate-spin" /> {t('mangaReader.preparingNextChapter')}
          </div>
        )}
        <div ref={chainSentinel} className="w-full h-1" aria-hidden="true" />
      </div>
    );
  } else if (atEnd) {
    body = (
      <div className="absolute inset-0 flex items-center justify-center"
        onPointerDown={onStripDown} onPointerUp={onStripUp}
        onPointerCancel={() => { stripTap.current = null; }}>{endCard}</div>
    );
  } else {
    body = (
      <div className={`absolute inset-0 ${fit === 'original' || zoom.s > 1 ? 'overflow-auto' : 'overflow-hidden'} touch-none`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
        {/* dir=ltr so that RTL spreads put the earlier page on the RIGHT (manga order) */}
        <div dir="ltr" className={`min-h-full flex items-center justify-center ${rtl ? 'flex-row-reverse' : 'flex-row'}`}
          style={{ transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.s})`, transformOrigin: 'center', transition: pinch.current || pan.current ? 'none' : 'transform 80ms linear', filter, willChange: 'transform', backfaceVisibility: 'hidden' }}>
          {visiblePages.map(i => (
            <div key={pages[i]} className="relative page-enter" style={fitStyle(visiblePages.length)}>
              <PageImg src={pages[i]} alt={t('mangaReader.pageAria', { n: i + 1 })} className="block select-none w-full h-full object-contain" eager light={light} />
              {trFor(pages[i]) && <TranslatedLayer src={pages[i]} bubbles={trFor(pages[i])} lang={trLangOf(pages[i])} plate={plate} onOpen={(b) => setTrSheet({ ...b, lang: trLangOf(pages[i]) })} />}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const shell = (
    <div ref={rootRef} className="fixed inset-0 z-[150] select-none overflow-hidden" style={{ background: bg, touchAction: 'pan-y' }} dir={dir}>
      {body}
      {tools}
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(shell, document.body) : shell;
}
