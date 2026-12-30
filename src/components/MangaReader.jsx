import { House } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { scoped } from '@/lib/accountScope';
import { Bookmark } from 'lucide-react';
/**
 * MangaReader — full-screen chapter reader. One bar on top (close, work and
 * chapter, translation, settings) and one dock at the bottom (previous chapter,
 * page bar, next chapter). The tools sit in the dock on an upright phone, and
 * move into the top bar where height is short or width is plenty. Panels are
 * the player's own Sheet: pulled down to close on a phone, a side drawer on
 * wide screens. A double tap hides and shows everything.
 *
 * Reading modes: RTL / LTR (single page or two-page spread) and vertical
 * webtoon with adjustable gap. Display: fit width / height / original, pinch,
 * Ctrl+wheel and button zoom, brightness + warmth filter, AMOLED / gray /
 * light background. Next 3 pages are decoded ahead, keyboard + tap zones,
 * auto-scroll, fullscreen, chapter list with search, end-of-chapter card.
 * MangaDex + translation-team credit stays visible at the end of each chapter.
 */
import { useWakeLock } from '../hooks/useWakeLock';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue } from 'framer-motion';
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
import { PLAYER_ACCENT, accentAlpha, HUD_EASE, PlayerLoader, ZordMark } from './player/PlayerChrome';
import Sheet, { fromScreenEdge, useBox } from './player/Sheet';
import {
  X, ChevronLeft, ChevronRight, Rows3, BookOpen, Loader2, AlertCircle, Settings,
  Columns2, Square, MoveHorizontal, MoveVertical, Sun, Flame, Check,
  List, Play, Pause, Minus, Plus, Search, ArrowUpDown, ExternalLink, Languages, Expand, Hourglass, Sparkles,
} from 'lucide-react';

const ACCENT = PLAYER_ACCENT;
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
  const imgRef = useRef(null);
  // Mounted per page (keyed by its address). A page that was decoded ahead can
  // finish before React listens, so ask the image itself once.
  useEffect(() => { if (imgRef.current?.complete && imgRef.current.naturalWidth) setState('ok'); }, []);
  // Blank top/bottom margins removed in the background; the cropped copy swaps in when ready
  useEffect(() => {
    if (!crop) { setCur(src); return undefined; }
    let alive = true;
    croppedPage(src).then((u) => { if (alive && u) setCur(u); });
    return () => { alive = false; };
  }, [src, crop]);
  return (
    <div className="relative" style={state === 'ok' ? undefined : { minHeight: '55vh', minWidth: '40vw' }}>
      <img ref={imgRef} src={cur} alt={alt} className={`transition-opacity duration-300 motion-reduce:transition-none ${state === 'ok' ? 'opacity-100' : 'opacity-0'} ${className}`} style={style} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
        onLoad={() => setState('ok')}
        onError={() => {
          if (cur === src && canRelay(src)) setCur(IMG_RELAY + encodeURIComponent(src));
          else setState('failed');
        }} />
      {state !== 'ok' && (
        <div className={`absolute inset-0 flex items-center justify-center text-xs pointer-events-none ${light ? 'text-black/40' : 'text-white/30'}`}>
          {state === 'failed' ? t('mangaReader.pageLoadFailed') : <span className={`w-7 h-7 rounded-full border-2 animate-spin ${light ? 'border-black/15' : 'border-white/15'} !border-t-primary`} />}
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
        // Lettering drawn over artwork: the art is continued behind the new words.
        const art = !plate && sampled?.art;
        const fg = plate ? '#ffffff' : (sampled?.fg || FALLBACK_INK);
        return (
          <button key={`${i}-${String(b.text || '').slice(0, 12)}`}
            onClick={(e) => { e.stopPropagation(); onOpen?.(b); }}
            className="absolute pointer-events-auto overflow-hidden flex items-center justify-center text-center transition-opacity hover:opacity-95"
            style={{
              top: `${top}%`, left: `${left}%`, width: `${width}%`, height: `${height}%`,
              background: art ? `url("${art}") center / 100% 100% no-repeat` : bg,
              color: fg,
              borderRadius: art ? 0 : '0.5em',
              boxShadow: art ? 'none' : `0 0 0 0.06em ${bg}`,
              textShadow: art ? `0 0 3px ${bg}, 0 0 3px ${bg}, 0 0 5px ${bg}` : 'none',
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

const Seg = ({ id, options, value, onChange }) => (
  <div className="flex gap-1 rounded-xl bg-white/[0.06] p-1" role="group">
    {options.map(([v, l, I]) => (
      <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
        className={`relative flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-1.5 text-[12px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${value === v ? 'text-primary-foreground' : 'text-white/75 hover:text-white'}`}>
        {value === v && <motion.span layoutId={`reader-seg-${id}`} transition={HUD_EASE} className="absolute inset-0 rounded-lg bg-primary" />}
        <span className="relative flex items-center gap-1.5">{I && <I size={15} className="hidden min-[380px]:block" />} {l}</span>
      </button>
    ))}
  </div>
);

function Switch({ label, hint, checked, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="my-1 flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold text-white/90">{label}</span>
        {hint && <span className="mt-0.5 block text-[11.5px] leading-relaxed text-white/55">{hint}</span>}
      </span>
      <span className={`relative h-7 w-12 flex-shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-primary' : 'bg-white/20'}`} dir="ltr">
        <span className={`absolute left-1 top-1 h-5 w-5 rounded-full shadow transition-transform duration-200 ${checked ? 'translate-x-5 bg-primary-foreground' : 'bg-white'}`} />
      </span>
    </button>
  );
}

function Field({ label, icon: Icon, children }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-white/70">{Icon && <Icon size={14} />} {label}</p>
      {children}
    </div>
  );
}

const Slider = ({ label, icon, value, onChange, ...range }) => (
  <Field label={label} icon={icon}>
    <input type="range" value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} className="h-6 w-full cursor-pointer accent-primary" {...range} />
  </Field>
);

// Surface of the top bar and the dock
const surface = 'bg-black/95 text-white backdrop-blur-md';

function ToolBtn({ icon: Icon, label, onClick, active, caption = '' }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.86 }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}
      onClick={(e) => { e.stopPropagation(); onClick?.(); }} aria-label={label} title={label} aria-pressed={active || undefined}
      className={`flex flex-shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${caption ? 'h-12 min-w-0 flex-1 flex-col gap-1' : 'h-11 w-11'} ${active ? 'bg-primary/15 text-primary' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>
      <Icon size={20} strokeWidth={1.9} />
      {caption && <span className="max-w-full truncate px-0.5 text-[11px] font-bold leading-none">{caption}</span>}
    </motion.button>
  );
}

// Paged mode: the old page leaves towards the finger while the new one follows it in.
const TURN = {
  enter: (d) => ({ x: `${d * 100}%`, opacity: 1 }),
  center: { x: 0, opacity: 1 },
  exit: (d) => ({ x: `${d * -35}%`, opacity: 0 }),
};

export default function MangaReader({
  onMarkUnread,
  pages: rawPages = [],
  loading = false,
  error = null,
  officialReaders = [],
  externalUrl = null,        // official page for a chapter that only exists as a link
  malId = '',                // work ids, only used to label error reports
  workKey = '',
  workTitle = '',
  chapterTitle = '',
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
  const navigate = useNavigate();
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
  const [langNoteOn, setLangNoteOn] = useState(true);
  const trimCount = cut.head + cut.tail;
  const [mode, setModeState] = useState(initialMode);                                  // 'rtl' | 'ltr' | 'vertical'
  const [spread, setSpreadState] = useState(() => pref('zord_reader_spread', 'single')); // 'single' | 'double'
  const [fit, setFitState] = useState(() => pref('zord_reader_fit', 'width'));          // 'width' | 'height' | 'original'
  const [night, setNightState] = useState(() => pref('zord_reader_night', 'false') === 'true');
  const setNight = (v) => { setNightState(v); setPref('zord_reader_night', String(v)); };
  const [oneHand, setOneHandState] = useState(() => pref('zord_reader_onehand', 'false') === 'true');
  const setOneHand = (v) => { setOneHandState(v); setPref('zord_reader_onehand', String(v)); };
  // Saved scenes: page, how far down that page, and a name. No limit.
  const markKey = scoped(`zord_scenes_${workTitle || ''}_${currentChapter ?? ''}`);
  const [marksVersion, setMarksVersion] = useState(0);
  const marks = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(markKey) || '[]'); } catch { return []; }
  }, [markKey, marksVersion]);
  const writeMarks = (next) => {
    try { localStorage.setItem(markKey, JSON.stringify(next)); } catch { /* storage full */ }
    setMarksVersion((v) => v + 1);
  };
  const [scenesOpen, setScenesOpen] = useState(false);
  const [sceneName, setSceneName] = useState('');
  const [flow, setFlow] = useState(0);
  const [showBreaks, setShowBreaksState] = useState(() => pref('zord_reader_breaks', 'true') === 'true');
  const setShowBreaks = (v) => { setShowBreaksState(v); setPref('zord_reader_breaks', String(v)); };
  const [gap, setGapState] = useState(() => Number(pref('zord_reader_gap', '0')));
  const [bright, setBrightState] = useState(() => Number(pref('zord_reader_brightness', '1')));
  const [warmth, setWarmthState] = useState(() => Number(pref('zord_reader_warmth', '0')));
  const [bg, setBgState] = useState(() => pref('zord_manga_bg', '#000000'));
  const [scrollSpeed, setScrollSpeedState] = useState(() => Number(pref('zord_reader_autospeed', '80')));
  const [page, setPage] = useState(0);
  useWakeLock(true);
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
  const [setTab, setSetTab] = useState('read');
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
  const box = useBox(rootRef);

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
  useLayoutEffect(() => { if (paged) scrollRef.current?.scrollTo?.(0, 0); }, [paged, spreadIdx, pages]);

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
    baseIndex.current = (currentChapter || 1) - 1;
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
  // The chapter the reader was opened on: the first one in the continuous chain.
  const baseIndex = useRef(0);
  useEffect(() => {
    if (!activeGroup) {
      // Scrolled back up into the first chapter: say so, or the arrows stay a chapter ahead.
      if (lastGroup.current) {
        crossRef.current = baseIndex.current + 1;
        onChapterChange?.(baseIndex.current);
      }
      lastGroup.current = 0;
      return;
    }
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
    }, { root: scrollRef.current, rootMargin: '5000px 0px', threshold: 0 });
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

  // Which way the page moves: +1 brings the new page in from the right.
  const [turn, setTurn] = useState(1);
  const dragX = useMotionValue(0);
  const next = useCallback(() => {
    if (paged) {
      setTurn(rtl ? -1 : 1);
      if (atEnd) { onNextChapter?.(); return; }
      if (spreadIdx < spreads.length - 1) goSpread(spreadIdx + 1);
      else setAtEnd(true);
    } else {
      const el = scrollRef.current;
      if (el) el.scrollBy({ top: el.clientHeight * 0.85, behavior: 'smooth' });
    }
  }, [paged, atEnd, spreadIdx, spreads.length, goSpread, onNextChapter, rtl]);

  const prev = useCallback(() => {
    if (paged) {
      setTurn(rtl ? 1 : -1);
      if (atEnd) { setAtEnd(false); return; }
      if (spreadIdx > 0) goSpread(spreadIdx - 1);
      else onPrevChapter?.();
    } else {
      const el = scrollRef.current;
      if (el) el.scrollBy({ top: -el.clientHeight * 0.85, behavior: 'smooth' });
    }
  }, [paged, atEnd, spreadIdx, goSpread, onPrevChapter, rtl]);

  const saveScene = () => {
    const el = scrollRef.current;
    let at = page;
    let offset = 0;
    if (!paged && el) {
      const top = el.getBoundingClientRect().top;
      const found = pageRefs.current.findIndex((node) => node && node.getBoundingClientRect().bottom > top + 1);
      if (found >= 0) {
        const rect = pageRefs.current[found].getBoundingClientRect();
        at = found;
        offset = Math.max(0, (top - rect.top) / (rect.height || 1));
      }
    }
    writeMarks([...marks, { id: Date.now(), page: at, offset, name: sceneName.trim() || `${lang === 'en' ? 'Scene' : 'مشهد'} ${marks.length + 1}` }]);
    setSceneName('');
  };
  const openScene = (scene) => {
    setScenesOpen(false);
    jumpTo(scene.page);
    if (paged) return;
    // Placed again after images load, because their heights change.
    const place = () => {
      const el = scrollRef.current;
      const node = pageRefs.current[scene.page];
      if (!el || !node) return;
      const rect = node.getBoundingClientRect();
      el.scrollTop += rect.top - el.getBoundingClientRect().top + rect.height * scene.offset;
    };
    [60, 400, 900].forEach((ms) => setTimeout(place, ms));
  };
  // A webtoon strip slides continuously, like a video timeline.
  useEffect(() => {
    const el = scrollRef.current;
    if (paged || !el) return undefined;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setFlow(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)));
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    return () => { el.removeEventListener('scroll', read); cancelAnimationFrame(frame); };
  }, [paged, pages]);

  const jumpTo = (p) => {
    if (paged) { const i = spreads.findIndex(s => s.includes(p)); setTurn((p >= page) === rtl ? -1 : 1); goSpread(i < 0 ? 0 : i); }
    else { setPage(p); pageRefs.current[p]?.scrollIntoView({ block: 'start' }); }
  };

  // Comix-style bottom scrub bar: a single press-or-drag track maps straight
  // to a page, instead of Comix's own plain slider-in-a-popup. RTL-aware
  // (the fill and the drag direction both flip for right-to-left reading),
  // live while reading (the fill tracks `page` even when nobody is touching
  // it), and the page-number bubble only appears while actually scrubbing,
  // so it doesn't sit in the way on every frame like a fixed label would.
  // Pages follow the manga's direction; a webtoon strip follows the interface.
  const barRtl = paged ? rtl : dir === 'rtl';
  const scrubTrackRef = useRef(null);
  const scrubPageFromClientY = useCallback((clientY) => {
    const el = scrubTrackRef.current;
    if (!el || pages.length < 2) return 0;
    const r = el.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (clientY - r.top) / r.height));
    const strip = scrollRef.current;
    if (!paged && strip) { strip.scrollTop = f * (strip.scrollHeight - strip.clientHeight); setFlow(f); }
    return Math.round(f * (pages.length - 1));
  }, [pages.length, paged]);
  const onScrubDown = (e) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setScrubPage(scrubPageFromClientY(e.clientY));
  };
  const onScrubMove = (e) => {
    if (scrubPage === null) return;
    setScrubPage(scrubPageFromClientY(e.clientY));
  };
  const onScrubUp = () => {
    if (scrubPage === null) return;
    if (paged) jumpTo(scrubPage);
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
  const swipe = useRef(false);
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
      swipe.current = false;
      dragX.set(0);
    } else {
      tapStart.current = { x: e.clientX, y: e.clientY, t: Date.now() };
      swipe.current = zoom.s <= 1 && e.pointerType !== 'mouse' && fit !== 'original' && !fromScreenEdge(e);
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
    } else if (swipe.current && tapStart.current) {
      const dx = e.clientX - tapStart.current.x;
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - tapStart.current.y)) dragX.set(dx);
    }
  };
  const onUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const wasPan = pan.current && (Math.abs(e.clientX - pan.current.x) > 8 || Math.abs(e.clientY - pan.current.y) > 8);
    pan.current = null;
    const t = tapStart.current;
    tapStart.current = null;
    const pulled = dragX.get();
    if (pulled) {
      const quick = Math.abs(pulled) > 30 && Date.now() - (t?.t || 0) < 250;
      animate(dragX, 0, { duration: 0.28, ease: [0.22, 1, 0.36, 1] });
      // The page follows the finger: pulling right brings in the page on the left.
      if (e.type !== 'pointercancel' && (quick || Math.abs(pulled) > Math.min(140, box.w * 0.22))) { if ((pulled > 0) === rtl) next(); else prev(); }
      return;
    }
    if (e.type === 'pointercancel') return;
    if (!t || wasPan || Math.abs(e.clientX - t.x) > 10 || Math.abs(e.clientY - t.y) > 10 || Date.now() - t.t > 400) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (oneHand && zoom.s <= 1 && (e.clientY - r.top) / r.height > 0.65) { registerTap(next); return; }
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
    const el = e.currentTarget;
    const box_ = el.getBoundingClientRect();
    if (oneHand && (e.clientY - box_.top) / box_.height > 0.65) { registerTap(() => el.scrollBy({ top: box_.height * 0.8, behavior: 'smooth' })); return; }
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
  const rowFar = (r, idx) => (r.group === 0 ? Math.abs(r.idx - page) : Math.abs(idx - viewRow)) > 14;
  const heights = useRef(new Map());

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

  // While scrolling, the bar always names the chapter actually on screen.
  const pillNumber = activeGroup > 0 && chain[activeGroup - 1]
    ? chain[activeGroup - 1].number
    : (chapterNumber || '');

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

  // ── Layout: upright phone, or enough width / too little height ───────────
  const wide = box.w >= 640 || box.h < 480;
  const openMini = () => {
    const ok = openMiniReader({
      pages,
      initialPage: page,
      title: chapterNumber ? t('mangaReader.chapterNumber', { n: chapterNumber }) : t('miniScreen.readerTitle'),
      subtitle: t('miniScreen.readerSubtitle'),
      chapterLabel: chapterNumber ? t('mangaReader.chapterNumber', { n: chapterNumber }) : '',
      onPageChange,
    });
    if (ok) onClose?.();
  };
  const toTop = () => {
    if (paged) { jumpTo(0); }
    else scrollRef.current?.scrollTo?.({ top: 0, behavior: 'smooth' });
  };
  const toolList = [
    chapters?.length ? { icon: List, label: t('mangaReader.chaptersList'), caption: t('mangaReader.chapters'), onClick: toggleChapters, active: panel === 'chapters' } : null,
    pages.length ? { icon: auto ? Pause : Play, label: t('mangaReader.autoScroll'), caption: t('mangaReader.autoShort'), onClick: () => setAuto(v => !v), active: auto } : null,
  ].filter(Boolean);

  const scrubDisplay = scrubPage ?? page;
  const scrubPct = pages.length > 1 ? (scrubDisplay / (pages.length - 1)) * 100 : 0;
  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const stop = (e) => e.stopPropagation();

  // A chapter switcher pill and a tool rail on the right, in My Zord black and red.
  const railTools = [{ icon: House, label: lang === 'en' ? 'Home' : 'الرئيسية', onClick: () => { onClose?.(); window.setTimeout(() => navigate('/'), 0); } },
    { icon: BookOpen, label: lang === 'en' ? 'Title details' : 'صفحة العمل', onClick: onClose },pages.length ? { icon: Bookmark, label: lang === 'en' ? 'Saved scenes' : 'المشاهد المحفوظة', onClick: () => setScenesOpen(true), active: scenesOpen } : null, ...toolList.map(({ caption: _caption, ...tool }) => tool),
    { icon: Settings, label: t('mangaReader.settings'), onClick: () => setPanel('settings'), active: panel === 'settings' },
  ].filter(Boolean);
  const pillArrow = (Icon, label, go) => (
    <button type="button" onClick={(e) => { e.stopPropagation(); go?.(); }} disabled={!go} aria-label={label}
      className="grid h-11 w-10 place-items-center text-primary disabled:text-white/25"><Icon size={20} /></button>
  );
  const topBar = (
    <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={HUD_EASE} onClick={stop} dir="ltr"
      className="pointer-events-none absolute bottom-20 right-2 z-30 flex flex-col items-end gap-2" style={{ top: 'calc(var(--safe-top, 0px) + 8px)' }}>
      <div dir="ltr" className={`pointer-events-auto flex items-center rounded-xl border border-white/10 ${surface}`}>
        {pillArrow(ChevronLeft, t('mangaReader.prevChapter'), onPrevChapter)}
        <button type="button" onClick={() => { if (chapters?.length) toggleChapters(); }} className="h-11 px-1 text-[13px] font-black tabular-nums">
          Ch.{pillNumber || currentChapter || ''}{lastChapterNumber ? <span className="text-white/50"> / {lastChapterNumber}</span> : null}
        </button>
        {pillArrow(ChevronRight, t('mangaReader.nextChapter'), onNextChapter)}
      </div>
      <div className={`pointer-events-auto flex min-h-0 flex-col gap-0.5 overflow-y-auto rounded-xl border border-white/10 p-0.5 ${surface}`}>
        {railTools.map((tool) => <div key={tool.label} className="flex-shrink-0"><ToolBtn {...tool} /></div>)}
      </div>
    </motion.div>
  );

  // Short notes under the bar: another language, skipped promo pages.
  const notes = ((mismatchNote && langNoteOn) || (trimCount > 0 && trimNoticeOn)) && (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={HUD_EASE} dir={dir}
      className="pointer-events-none absolute left-16 right-16 z-20 mx-auto flex max-w-md flex-col gap-1.5" style={{ top: `calc(var(--safe-top, 0px) + ${box.h < 480 ? 56 : 64}px)` }}>
      {mismatchNote && langNoteOn && (
        <motion.div drag="x" dragSnapToOrigin onDragEnd={(e, info) => { if (Math.abs(info.offset.x) > 70) setLangNoteOn(false); }} onClick={(e) => e.stopPropagation()} className={`pointer-events-auto flex items-center gap-2 rounded-xl ps-3 text-[12px] font-bold text-white/85 ${surface}`}>
          <Languages size={14} className="flex-shrink-0 text-primary" />
          <p className="min-w-0 flex-1 py-2" dir="auto">{mismatchNote}</p>
          <button type="button" onClick={(e) => { e.stopPropagation(); setLangNoteOn(false); }} aria-label={t('mangaReader.hide')} className="grid h-10 w-10 flex-shrink-0 place-items-center text-white/60 hover:text-white"><X size={15} /></button>
        </motion.div>
      )}
      {trimCount > 0 && trimNoticeOn && (
        <motion.div drag="x" dragSnapToOrigin onDragEnd={(e, info) => { if (Math.abs(info.offset.x) > 70) setTrimNoticeOn(false); }} onClick={(e) => e.stopPropagation()} className={`pointer-events-auto flex items-center gap-2 rounded-xl ps-3 text-[12px] font-bold text-white/85 ${surface}`}>
          <Sparkles size={14} className="flex-shrink-0 text-primary" />
          <p className="min-w-0 flex-1 py-2">{t('mangaReader.skippedPagesNotice', { n: trimCount, noun: trimCount === 1 ? t('mangaReader.promoPageSingular') : t('mangaReader.promoPagePlural') })}</p>
          <button type="button" onClick={(e) => { e.stopPropagation(); setTrimNoticeOn(false); }} aria-label={t('mangaReader.hide')} className="grid h-10 w-10 flex-shrink-0 place-items-center text-white/60 hover:text-white"><X size={15} /></button>
        </motion.div>
      )}
    </motion.div>
  );

  const zoomStep = (Icon, label, f) => (
    <button type="button" onClick={(e) => { e.stopPropagation(); zoomBy(f); }} aria-label={label} title={label}
      className="grid h-11 w-9 place-items-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Icon size={17} /></button>
  );
  const fitTitle = paged ? (fit === 'width' ? t('mangaReader.fitWidth') : fit === 'height' ? t('mangaReader.fitHeight') : t('mangaReader.fitOriginal')) : t('mangaReader.fitFull');
  const zoomRow = (
    <div className="flex flex-shrink-0 items-center" dir="ltr">
      {zoomStep(Minus, t('mangaReader.zoomOut'), 0.8)}
      <button type="button" onClick={(e) => { e.stopPropagation(); cycleFit(); }} aria-label={t('mangaReader.fitAria')} title={fitTitle}
        className="h-11 min-w-[52px] rounded-xl px-1 text-[12.5px] font-bold tabular-nums text-white/90 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{zoomPct}%</button>
      {zoomStep(Plus, t('mangaReader.zoomIn'), 1.25)}
    </div>
  );

  // Previous chapter, the page bar, next chapter. Press or drag the bar to jump;
  // a preview of the page rides above the finger.
  // Vertical page slider on the left edge: first page at the top.
  const dock = pages.length > 1 && (
    <motion.div initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={HUD_EASE} onClick={stop} dir="ltr"
      className={`absolute bottom-3 left-0.5 top-3 z-30 flex w-7 flex-col items-center gap-1.5 text-white [text-shadow:0_0_4px_#000]`}>
      <span className="text-[12px] font-black tabular-nums">{scrubDisplay + 1}</span>
      <div ref={scrubTrackRef} role="slider" tabIndex={0} aria-orientation="vertical" aria-label={t('mangaReader.pageBar')} aria-valuemin={1} aria-valuemax={pages.length} aria-valuenow={scrubDisplay + 1}
        className="relative flex w-full flex-1 cursor-pointer touch-none justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        onPointerDown={onScrubDown} onPointerMove={onScrubMove} onPointerUp={onScrubUp} onPointerCancel={() => setScrubPage(null)}>
        <div className="relative h-full w-[3px] rounded-full bg-black/45">
          <div className="absolute inset-x-0 top-0 rounded-full bg-primary" style={{ height: `${paged ? scrubPct : flow * 100}%` }} />
          <div className="absolute left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-primary shadow-[0_0_4px_#000]" style={{ top: `calc(${paged ? scrubPct : flow * 100}% - 6px)` }} />
          {marks.map((scene) => (
            <button key={scene.id} type="button" aria-label={scene.name}
              onPointerDown={stop} onClick={(e) => { e.stopPropagation(); openScene(scene); }}
              className="absolute left-3 h-3 w-3 -translate-y-1/2 rounded-full bg-amber-400" style={{ top: `${((scene.page + Math.min(1, scene.offset)) / pages.length) * 100}%` }} />
          ))}
        </div>
      </div>
      <span className="text-[12px] font-bold tabular-nums text-white/55">{pages.length}</span>
    </motion.div>
  );

  const endCard = (
    <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="m-auto flex w-full max-w-sm flex-col items-center px-6 pb-36 pt-20 text-center" dir={dir}>
      <motion.span initial={{ scale: 0.4 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 300, damping: 16, delay: 0.1 }}
        className="grid h-16 w-16 place-items-center rounded-full bg-primary text-primary-foreground"><Check size={34} strokeWidth={3} /></motion.span>
      <p className={`mt-4 text-xl font-black ${light ? 'text-black' : 'text-white'}`}>{t('mangaReader.endOfChapter')}</p>
      <p className={`mt-1 text-[13px] font-bold ${light ? 'text-black/60' : 'text-white/65'}`}>
        {onNextChapter ? (nextLabel ? t('mangaReader.nextIsLabel', { label: nextLabel }) : t('mangaReader.nextChapterReady')) : t('mangaReader.lastChapterAvailable')}
      </p>
      <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={(e) => { e.stopPropagation(); (onNextChapter || onClose)?.(); }}
        className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[14px] font-black text-primary-foreground">
        {onNextChapter ? <>{t('mangaReader.nextChapter')} <NextIcon size={18} strokeWidth={2.6} /></> : t('mangaReader.workPage')}
      </motion.button>
      {paged && <button type="button" onClick={(e) => { e.stopPropagation(); setTurn(rtl ? 1 : -1); setAtEnd(false); }} className={`mt-2 h-11 px-4 text-[13px] font-bold ${light ? 'text-black/60' : 'text-white/65'}`}>{t('mangaReader.backToLastPage')}</button>}
      {credit && (
        attribution?.url
          ? <a href={attribution.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={`mt-4 text-[11.5px] ${light ? 'text-black/55' : 'text-white/55'} hover:underline`}>{credit}</a>
          : <p className={`mt-4 text-[11.5px] ${light ? 'text-black/55' : 'text-white/55'}`}>{credit}</p>
      )}
    </motion.div>
  );

  // ── Panels ───────────────────────────────────────────────────────────────
  const sheetProps = { side: wide, dir, closeLabel: t('mangaReader.close') };
  const chapterPanel = (
    <Sheet open={panel === 'chapters' && chapters?.length > 0} {...sheetProps} onClose={() => setPanel(null)} title={t('mangaReader.chapters')} hint={workTitle}>
      <ChapterList chapters={chapters || []} current={(activeChapterIndex ?? currentChapter) - 1} query={chQuery} onQuery={setChQuery} desc={chDesc} onDesc={() => setChDesc(v => !v)}
        onPick={(key) => { setPanel(null); onSelectChapter?.(key); }} />
    </Sheet>
  );

  const resetReaderSettings = () => {
    setMode('vertical'); setSpread('single'); setFit('width'); setGap(0);
    setBright(1); setWarmth(0); setBg('#000000'); setScrollSpeed(80);
    setSkipNon(true); setCrop(true); setContinuous(false); setPlate(false);
  };

  const settingsPanel = (
    <Sheet open={panel === 'settings'} {...sheetProps} onClose={() => setPanel(null)} title={t('mangaReader.readerSettingsTitle')}>
      <div className="flex-shrink-0 px-4 pt-3">
        <Seg id="tab" value={setTab} onChange={setSetTab} options={[['read', t('mangaReader.tabRead')], ['look', t('mangaReader.tabLook')], ['lang', t('mangaReader.tabLang')]]} />
      </div>
      <motion.div key={setTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={HUD_EASE} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5">
        {setTab === 'read' && (
          <>
            <Field label={t('mangaReader.readingMethod')}>
              <Seg id="mode" value={mode} onChange={setMode} options={[['rtl', t('mangaReader.modeRtl'), BookOpen], ['ltr', t('mangaReader.modeLtr'), BookOpen], ['vertical', t('mangaReader.modeWebtoon'), Rows3]]} />
            </Field>
            {paged && (
              <Field label={t('mangaReader.pageDisplay')}>
                <Seg id="spread" value={spread} onChange={setSpread} options={[['single', t('mangaReader.singlePage'), Square], ['double', t('mangaReader.doublePage'), Columns2]]} />
              </Field>
            )}
            {!paged && <Slider label={t('mangaReader.pageGap', { n: gap })} min={0} max={48} step={2} value={gap} onChange={setGap} />}
            <Field label={t('mangaReader.autoScrollSpeed')}>
              <Seg id="speed" value={scrollSpeed} onChange={setScrollSpeed} options={SCROLL_SPEEDS.map(s => [s.v, t(`mangaReader.speed.${s.key}`)])} />
            </Field>
            <Switch label={t('mangaReader.continuousScroll')} hint={t('mangaReader.continuousScrollDesc')} checked={continuous} onChange={setContinuous} />
            {continuous && <Switch label={lang === 'en' ? 'Show chapter breaks' : 'إظهار الفاصل بين الفصول'} checked={showBreaks} onChange={setShowBreaks} />}
            <Switch label={t('mangaReader.skipIntroOutroAuto')} checked={skipNon} onChange={setSkipNon} />
            <Switch label={lang === 'en' ? 'Night filter' : 'فلتر ليلي'} checked={night} onChange={setNight} />
            <Switch label={lang === 'en' ? 'One-hand mode (tap the bottom to move on)' : 'وضع اليد الواحدة'} checked={oneHand} onChange={setOneHand} />
          </>
        )}
        {setTab === 'look' && (
          <>
            {paged && (
              <Field label={t('mangaReader.imageFit')}>
                <Seg id="fit" value={fit} onChange={setFit} options={[['width', t('mangaReader.widthLabel'), MoveHorizontal], ['height', t('mangaReader.heightLabel'), MoveVertical], ['original', t('mangaReader.originalLabel'), Expand]]} />
              </Field>
            )}
            <div className="flex items-center justify-between gap-3">
              <p className="text-[12.5px] font-bold text-white/70">{t('mangaReader.zoomLabel')}</p>
              {zoomRow}
            </div>
            <Field label={t('mangaReader.background')}>
              <div className="flex gap-2">
                {BACKGROUNDS.map(b => (
                  <button key={b.value} type="button" onClick={() => setBg(b.value)} aria-pressed={bg === b.value}
                    className={`h-12 flex-1 rounded-xl text-[12px] font-bold ring-2 ring-offset-2 ring-offset-[#121214] transition-shadow ${bg === b.value ? 'ring-primary' : 'ring-white/10'}`}
                    style={{ background: b.value, color: b.value === '#f2f2f2' ? '#111' : '#fff' }}>{t(`mangaReader.bg.${b.key}`)}</button>
                ))}
              </div>
            </Field>
            <Slider icon={Sun} label={t('mangaReader.brightnessLabel', { pct: Math.round(bright * 100) })} min={0.3} max={1} step={0.05} value={bright} onChange={setBright} />
            <Slider icon={Flame} label={t('mangaReader.warmthLabel', { pct: Math.round(warmth * 100) })} min={0} max={0.6} step={0.05} value={warmth} onChange={setWarmth} />
            <Switch label={t('mangaReader.autoCropMargins')} checked={cropOn} onChange={setCrop} />
          </>
        )}
        {setTab === 'lang' && (
          <>
            {onChapterLangChange && (
              <Field label={t('mangaReader.chaptersLanguage')} icon={Languages}>
                <Seg id="lang" value={chapterLang || 'auto'} onChange={onChapterLangChange} options={[['auto', t('mangaReader.autoOption')], ['ar', t('mangaReader.arabic')], ['en', t('mangaReader.english')]]} />
                <p className="mt-2 text-[11.5px] leading-relaxed text-white/55">{t('mangaReader.chapterLangDefaultNote')}</p>
              </Field>
            )}
            <Switch label={t('mangaReader.autoTranslation')} hint={t('mangaReader.autoTranslationDesc')} checked={showTr} onChange={toggleTrView} />
            <Switch label={t('mangaReader.darkPlateBehindText')} hint={t('mangaReader.darkPlateDesc')} checked={plate} onChange={setPlate} />
            {trErr && <p className="text-[12px] leading-relaxed text-orange-300">{trErr}</p>}
          </>
        )}
        <button type="button" onClick={resetReaderSettings} className="h-11 w-full rounded-xl bg-white/[0.06] text-[13px] font-bold text-white/80 transition-colors hover:bg-white/10">{t('mangaReader.resetSettings')}</button>
      </motion.div>
    </Sheet>
  );

  const trSheetModal = (
    <Sheet open={!!trSheet} {...sheetProps} onClose={() => setTrSheet(null)} title={trSheet?.lang === 'en' ? 'English translation' : 'الترجمة العربية'}>
      <div className="overflow-y-auto p-4">
        <p className="mb-3 text-[15px] leading-relaxed text-white" dir={trSheet?.lang === 'en' ? 'ltr' : 'rtl'}>{trSheet?.text}</p>
        {trSheet?.original && trSheet.original !== trSheet.text && (
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-white/60" dir="auto">{trSheet.original}</p>
        )}
      </div>
    </Sheet>
  );

  const tools = (
    <>
      {night && <div className="pointer-events-none absolute inset-0 z-[15] mix-blend-multiply" style={{ background: '#ffd2a1' }} />}
      <AnimatePresence>{showTools && topBar}</AnimatePresence>
      {scenesOpen && (
        <div onClick={(e) => { e.stopPropagation(); setScenesOpen(false); }} className="absolute inset-0 z-40 flex items-end bg-black/60">
          <div onClick={stop} className="max-h-[70%] w-full overflow-y-auto rounded-t-3xl border-t border-white/10 bg-black p-4">
            <div className="flex gap-2">
              <input value={sceneName} onChange={(e) => setSceneName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') saveScene(); }}
                placeholder={lang === 'en' ? 'Name this scene' : 'سمِّ هذا المشهد'} className="h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-transparent px-3 text-white" />
              <button type="button" onClick={saveScene} className="h-11 rounded-xl bg-primary px-4 font-black text-primary-foreground">{lang === 'en' ? 'Save' : 'حفظ'}</button>
            </div>
            {marks.map((scene) => (
              <div key={scene.id} className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 p-2">
                <button type="button" onClick={() => openScene(scene)} className="min-w-0 flex-1 truncate text-start text-[14px] font-bold text-white"><bdi>{scene.name}</bdi> <span className="text-white/40">· {scene.page + 1}</span></button>
                <button type="button" aria-label={lang === 'en' ? 'Delete' : 'حذف'} onClick={() => writeMarks(marks.filter((m) => m.id !== scene.id))} className="grid h-9 w-9 place-items-center text-white/50"><X size={16} /></button>
              </div>
            ))}
          </div>
        </div>
      )}
      <AnimatePresence>{showTools && !loading && !atEnd && notes}</AnimatePresence>
      <AnimatePresence>{showTools && dock}</AnimatePresence>
      {chapterPanel}
      {settingsPanel}
      {trSheetModal}
    </>
  );

  let body;
  if (loading) {
    body = (
      <PlayerLoader text={chapterNumber ? t('mangaReader.openingChapter', { n: chapterNumber }) : t('mangaReader.opening')} dir={dir} light={light} />
    );
  } else if (error || !pages.length) {
    body = (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
        {preparing
          ? <span className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: accentAlpha(0.15) }}><Hourglass size={28} style={{ color: ACCENT }} /></span>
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
              className="flex items-center gap-1.5 px-4 h-9 rounded-lg text-primary-foreground text-xs font-bold" style={{ background: ACCENT }}>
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
          {officialReaders.slice(0, 3).map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
              className="flex h-10 items-center rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground">
              {lang === 'en' ? `Read on ${link.site}` : `اقرأ على ${link.site}`}
            </a>
          ))}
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
                if (el && !rowFar(r, idx) && el.offsetHeight > 120) heights.current.set(r.src, el.offsetHeight);
                if (r.group === 0) pageRefs.current[r.idx] = el;
              }}
              className="w-full"
              style={{ marginBottom: idx < rows.length - 1 ? gap : 0, minHeight: rowFar(r, idx) ? (heights.current.get(r.src) || '60vh') : undefined }}>
              {r.group > 0 && r.idx === 0 && showBreaks && (
                <div className="my-6 flex flex-col items-center gap-2 border-y-4 border-primary bg-black py-14 text-white" dir={dir}>
                  <span className="rounded-full bg-primary px-6 py-2 text-[16px] font-black text-primary-foreground">
                    {t('mangaReader.chapterNumber', { n: r.number })}
                  </span>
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
                : <div style={{ height: heights.current.get(r.src) || '60vh' }} className={`flex w-full items-center justify-center ${light ? 'bg-neutral-100' : 'bg-neutral-900'}`}><span className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>}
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
      <div className="absolute inset-0 flex overflow-y-auto"
        onPointerDown={onStripDown} onPointerUp={onStripUp}
        onPointerCancel={() => { stripTap.current = null; }}>{endCard}</div>
    );
  } else {
    body = (
      <div ref={scrollRef} data-no-drag className={`absolute inset-0 overscroll-contain ${zoom.s > 1 ? 'overflow-hidden' : fit === 'original' ? 'overflow-auto' : 'overflow-y-auto overflow-x-hidden'}`}
        // A page taller than the screen (a phone on its side) scrolls down; sideways belongs to turning pages.
        style={{ touchAction: zoom.s > 1 ? 'none' : fit === 'original' ? 'pan-x pan-y' : 'pan-y' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
        <motion.div style={{ x: dragX }} className={fit === 'original' ? 'min-h-full' : 'h-full'}>
          <AnimatePresence initial={false} custom={turn} mode="popLayout">
            <motion.div key={spreadIdx} custom={turn} variants={TURN} initial="enter" animate="center" exit="exit" transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="min-h-full w-full">
              {/* dir=ltr so that RTL spreads put the earlier page on the RIGHT (manga order) */}
              <div dir="ltr" className={`flex min-h-[100dvh] items-center justify-center ${rtl ? 'flex-row-reverse' : 'flex-row'}`}
                style={{ transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.s})`, transformOrigin: 'center', transition: pinch.current || pan.current ? 'none' : 'transform 80ms linear', filter, willChange: 'transform', backfaceVisibility: 'hidden' }}>
                {visiblePages.map(i => (
                  <div key={pages[i]} className="relative" style={fitStyle(visiblePages.length)}>
                    <PageImg src={pages[i]} alt={t('mangaReader.pageAria', { n: i + 1 })} className="block select-none w-full h-full object-contain" eager light={light} />
                    {trFor(pages[i]) && <TranslatedLayer src={pages[i]} bubbles={trFor(pages[i])} lang={trLangOf(pages[i])} plate={plate} onOpen={(b) => setTrSheet({ ...b, lang: trLangOf(pages[i]) })} />}
                  </div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    );
  }

  const shell = (
    <div ref={rootRef} className="fixed inset-0 z-[150] select-none overflow-hidden" style={{ background: bg, touchAction: 'pan-y' }} dir={dir}>
      <MotionConfig reducedMotion="user">
        {body}
        {pages.length > 0 && !loading && <ZordMark small={box.w < 640} light={light} quiet={!showTools} className={`absolute left-[max(12px,env(safe-area-inset-left))] z-10 transition-[top] duration-300 ${showTools ? 'top-[calc(env(safe-area-inset-top)+64px)]' : 'top-[calc(env(safe-area-inset-top)+12px)]'}`} />}
        {tools}
      </MotionConfig>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(shell, document.body) : shell;
}

/** Page under the finger; loads only once the finger rests, so a fast drag costs nothing. */
function ScrubPreview({ src, label }) {
  const [shown, setShown] = useState('');
  useEffect(() => {
    if (isEco()) return undefined;
    const timer = setTimeout(() => setShown(src), 160);
    return () => clearTimeout(timer);
  }, [src]);
  return (
    <span className="block w-[88px] overflow-hidden rounded-xl bg-[#1c1c1f] text-white shadow-2xl ring-1 ring-white/15">
      {!isEco() && (
        <span className="block h-[116px] w-full bg-white/[0.06]">
          {shown === src && <img src={src} alt="" className="h-full w-full object-cover object-top" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
        </span>
      )}
      <span className="block py-1.5 text-center text-[12px] font-black tabular-nums" dir="ltr">{label}</span>
    </span>
  );
}

function ChapterList({ chapters, current, query, onQuery, desc, onDesc, onPick }) {
  const { t } = useLang();
  const activeRef = useRef(null);
  useEffect(() => { activeRef.current?.scrollIntoView({ block: 'center' }); }, []);
  const q = query.trim().toLowerCase();
  const list = (desc ? [...chapters].reverse() : chapters)
    .filter(c => !q || String(c.number).startsWith(q) || (c.title || '').toLowerCase().includes(q));
  return (
    <>
      <div className="flex flex-shrink-0 items-center gap-2 px-4 py-3">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-white/[0.07] px-3 focus-within:ring-2 focus-within:ring-primary">
          <Search size={16} className="flex-shrink-0 text-white/60" />
          <input value={query} onChange={e => onQuery(e.target.value)} placeholder={t('mangaReader.chapterNumPlaceholder')} aria-label={t('mangaReader.chapterNumPlaceholder')}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-[13px] placeholder:text-white/55" />
        </label>
        <button type="button" onClick={onDesc} className="flex h-11 flex-shrink-0 items-center gap-1.5 rounded-xl bg-white/[0.07] px-3 text-[12px] font-bold text-white/85">
          <ArrowUpDown size={14} /> {desc ? t('mangaReader.newest') : t('mangaReader.oldest')}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
        {list.slice(0, 400).map(c => {
          const on = c.key === current;
          return (
            <button key={c.key} type="button" ref={on ? activeRef : undefined} onClick={() => onPick(c.key)} aria-current={on || undefined}
              className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'bg-primary text-primary-foreground' : 'text-white/90 hover:bg-white/[0.06]'}`}>
              <span className="flex-shrink-0 text-[13.5px] font-black tabular-nums">{t('mangaReader.chapterNumber', { n: c.number })}</span>
              <span className={`min-w-0 flex-1 truncate text-[12.5px] ${on ? 'opacity-80' : 'text-white/60'}`} dir="auto">{c.title}</span>
              {c.external && <ExternalLink size={14} className="flex-shrink-0 opacity-60" />}
            </button>
          );
        })}
        {list.length === 0 && <p className="py-8 text-center text-[13px] text-white/60">{t('mangaReader.noResults')}</p>}
      </div>
    </>
  );
}
