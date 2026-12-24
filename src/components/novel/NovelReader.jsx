/**
 * NovelReader — full-screen text reader for the user's own EPUB and TXT files.
 * It shares its parts with the manga reader and the player: one bar on top, one
 * dock at the bottom, the same Sheet for panels, the user's main colour, and a
 * double tap to hide or show everything.
 *
 * Two ways to read: one long scroll per chapter, or pages that turn with a tap
 * or a swipe. The place is kept as the paragraph on screen, so changing the
 * text size or turning the phone never loses it.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, List, Maximize2, Minimize2, Minus, Plus, Search, Settings, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { getScopedPref, setScopedPref } from '@/lib/prefs';
import { bookPercent, placeAtPercent } from '@/lib/novels/text';
import { openBook } from '@/lib/novels/book';
import { getBookFile, getPlace, saveNovelContinue, savePlace } from '@/lib/novels/store';
import { HUD_EASE, PlayerLoader, ZordMark } from '../player/PlayerChrome';
import Sheet, { fromScreenEdge, useBox } from '../player/Sheet';
import '@/styles/novel.css';

const THEMES = {
  black: { bg: '#000000', ink: '#d6d3cd', light: false },
  gray: { bg: '#1c1c1e', ink: '#dedbd5', light: false },
  sepia: { bg: '#f1e7d0', ink: '#3d3222', light: true },
  white: { bg: '#fbfaf7', ink: '#1f1e1c', light: true },
};
const FONTS = {
  serif: "'Noto Naskh Arabic', 'Geeza Pro', 'Traditional Arabic', Georgia, 'Times New Roman', serif",
  sans: "'Noto Sans Arabic', 'SF Arabic', 'Segoe UI', system-ui, sans-serif",
};
const DEFAULTS = { mode: 'scroll', theme: 'black', font: 'serif', size: 19, line: 1.9, width: 'normal', justify: false };
const WIDTHS = { narrow: 560, normal: 700, wide: 900 };
const PREF = 'zord_novel_view';

function loadView() {
  try {
    const saved = getScopedPref(PREF, null, PREF);
    const value = typeof saved === 'string' ? JSON.parse(saved) : saved;
    const view = { ...DEFAULTS, ...(value || {}) };
    return { ...view, theme: THEMES[view.theme] ? view.theme : 'black', font: FONTS[view.font] ? view.font : 'serif', width: WIDTHS[view.width] ? view.width : 'normal' };
  } catch { return DEFAULTS; }
}

const GAP = 48;
const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, img, pre, td, dt, dd';

function Choice({ label, options, value, onChange }) {
  return (
    <div className="py-2.5">
      <p className="mb-1.5 text-[12px] font-bold text-white/60">{label}</p>
      <div className="flex gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button key={String(option.value)} type="button" role="radio" aria-checked={value === option.value} onClick={() => onChange(option.value)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 text-[13px] font-bold transition-colors ${value === option.value ? 'border-primary bg-primary/15 text-white' : 'border-white/10 bg-white/[0.04] text-white/70'}`}
            style={option.style}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Stepper({ label, value, text, min, max, step, onChange, less, more }) {
  const set = (next) => onChange(Math.round(Math.max(min, Math.min(max, next)) * 100) / 100);
  return (
    <div className="flex items-center gap-2 py-2">
      <p className="flex-1 text-[13px] font-bold text-white/80">{label}</p>
      <button type="button" aria-label={less} disabled={value <= min} onClick={() => set(value - step)} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 active:scale-90 disabled:opacity-35"><Minus size={16} /></button>
      <span className="w-12 text-center text-sm font-black tabular-nums">{text}</span>
      <button type="button" aria-label={more} disabled={value >= max} onClick={() => set(value + step)} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 active:scale-90 disabled:opacity-35"><Plus size={16} /></button>
    </div>
  );
}

export default function NovelReader({ workId, meta, title, imageUrl, genre, nextBook = null, onNextBook, onFinish = null, onClose }) {
  const { t, dir: uiDir } = useLang();
  const [book, setBook] = useState(null);
  const [error, setError] = useState('');
  const [chapter, setChapter] = useState(0);
  const [loading, setLoading] = useState(true);
  const [ui, setUi] = useState(true);
  const [panel, setPanel] = useState(null);
  const [view, setViewState] = useState(loadView);
  const [ratio, setRatio] = useState(0);
  const [page, setPage] = useState({ at: 0, of: 1 });
  const [query, setQuery] = useState('');
  const [seek, setSeek] = useState(null);
  const [full, setFull] = useState(false);
  const rootRef = useRef(null);
  const scrollRef = useRef(null);
  const textRef = useRef(null);
  const box = useBox(rootRef);
  // Where the current chapter should open: { b, r } | { anchor } | { end }.
  const wanted = useRef({ b: 0, r: 0 });
  const place = useRef(null);
  const ready = useRef(false);
  const settling = useRef(0);
  const timers = useRef({});

  const paged = view.mode === 'pages';
  const theme = THEMES[view.theme];
  const dir = book?.dir || meta.dir || 'ltr';
  const rtl = dir === 'rtl';
  const sizes = useMemo(() => (book ? book.chapters.map((c) => c.size) : []), [book]);
  const setView = (patch) => {
    setViewState((prev) => {
      const next = { ...prev, ...patch };
      setScopedPref(PREF, JSON.stringify(next));
      return next;
    });
  };

  const chapterName = useCallback((index) => book?.chapters[index]?.title || t('novel.part', { n: index + 1 }), [book, t]);

  // ── Open the file ─────────────────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    let opened = null;
    setBook(null); setError(''); setLoading(true);
    ready.current = false;
    (async () => {
      try {
        const buffer = await getBookFile(meta.id);
        if (!buffer) throw Object.assign(new Error('missing'), { code: 'missing' });
        opened = await openBook(buffer, `book.${meta.format}`);
        if (!alive) { opened.close(); return; }
        const saved = getPlace(workId, meta.id);
        const start = Math.max(0, Math.min(opened.chapters.length - 1, Number(saved?.c) || 0));
        wanted.current = { b: Number(saved?.b) || 0, r: Number(saved?.r) || 0 };
        setChapter(start);
        setBook(opened);
      } catch (err) {
        if (alive) { setError(err?.code || 'broken'); setLoading(false); }
      }
    })();
    return () => { alive = false; opened?.close(); };
  }, [meta.id, meta.format, workId]);

  // ── Position ──────────────────────────────────────────────────────────────
  const blocks = () => (textRef.current ? [...textRef.current.querySelectorAll(BLOCKS)] : []);

  /** The first paragraph on screen, by its place in the chapter. */
  const firstVisible = useCallback(() => {
    const host = scrollRef.current;
    const list = blocks();
    if (!host || !list.length) return 0;
    const frame = host.getBoundingClientRect();
    if (!paged) {
      const line = frame.top + 90;
      let low = 0;
      let high = list.length - 1;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (list[mid].getBoundingClientRect().bottom < line) low = mid + 1; else high = mid;
      }
      return low;
    }
    const index = list.findIndex((el) => [...el.getClientRects()].some((r) => r.right > frame.left + 4 && r.left < frame.right - 4));
    return Math.max(0, index);
  }, [paged]);

  const measure = useCallback(() => {
    const host = scrollRef.current;
    if (!host) return 0;
    if (paged) {
      const step = host.clientWidth + GAP;
      const of = Math.max(1, Math.round((host.scrollWidth + GAP) / step));
      const at = Math.max(0, Math.min(of - 1, Math.round(Math.abs(host.scrollLeft) / step)));
      setPage((prev) => (prev.at === at && prev.of === of ? prev : { at, of }));
      return of > 1 ? at / (of - 1) : 0;
    }
    const room = host.scrollHeight - host.clientHeight;
    return room > 8 ? Math.max(0, Math.min(1, host.scrollTop / room)) : 0;
  }, [paged]);

  const store = useCallback((toAccount = false) => {
    const spot = place.current;
    if (!spot || !book) return;
    savePlace(meta.id, spot);
    if (toAccount) saveNovelContinue({ workId, title, imageUrl, genre, book: meta.id, chapters: book.chapters.length, place: spot });
  }, [book, meta.id, workId, title, imageUrl, genre]);

  const record = useCallback(() => {
    if (!ready.current || !book) return;
    const r = measure();
    setRatio(r);
    place.current = { c: chapter, b: firstVisible(), r: Math.round(r * 1000) / 1000, pct: bookPercent(sizes, chapter, r) };
    clearTimeout(timers.current.local);
    timers.current.local = setTimeout(() => store(false), 350);
    if (!timers.current.account) {
      timers.current.account = setTimeout(() => { timers.current.account = null; store(true); }, 12000);
    }
  }, [book, chapter, firstVisible, measure, sizes, store]);
  const recordRef = useRef(record);
  recordRef.current = record;

  const jumpTo = useCallback((target) => {
    const host = scrollRef.current;
    if (!host) return;
    const list = blocks();
    let el = null;
    if (target.anchor) el = [...textRef.current.querySelectorAll('[data-id]')].find((node) => node.dataset.id === target.anchor) || null;
    else if (target.b > 0) el = list[Math.min(target.b, list.length - 1)] || null;
    const step = host.clientWidth + GAP;
    if (paged) {
      let at = 0;
      if (target.end) at = Math.round((host.scrollWidth + GAP) / step) - 1;
      else if (el) {
        const rect = el.getClientRects()[0] || el.getBoundingClientRect();
        const frame = host.getBoundingClientRect();
        const offset = rtl ? frame.right - rect.right : rect.left - frame.left;
        at = Math.floor((offset + Math.abs(host.scrollLeft) + 4) / step);
      } else if (target.r > 0) at = Math.round(target.r * (Math.round((host.scrollWidth + GAP) / step) - 1));
      host.scrollLeft = (rtl ? -1 : 1) * Math.max(0, at) * step;
    } else if (target.end) host.scrollTop = host.scrollHeight;
    else if (el) host.scrollTop += el.getBoundingClientRect().top - host.getBoundingClientRect().top - 88;
    else host.scrollTop = (target.r || 0) * Math.max(0, host.scrollHeight - host.clientHeight);
  }, [paged, rtl]);

  // ── Draw a chapter ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!book) return undefined;
    let alive = true;
    ready.current = false;
    setLoading(true);
    book.render(chapter).then((nodes) => {
      const host = textRef.current;
      if (!alive || !host) return;
      host.replaceChildren(...nodes);
      const settle = () => {
        if (!alive || Date.now() > settling.current) return;
        jumpTo(wanted.current);
      };
      settling.current = Date.now() + 4000;
      host.querySelectorAll('img').forEach((img) => img.addEventListener('load', settle, { once: true }));
      jumpTo(wanted.current);
      ready.current = true;
      setLoading(false);
      recordRef.current();
      store(true);
    }).catch(() => { if (alive) { setError('broken'); setLoading(false); } });
    return () => { alive = false; };
    // The chapter is drawn once; layout changes below only move the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, chapter]);

  // Text size, page mode or a turned phone: go back to the same paragraph.
  useLayoutEffect(() => {
    if (!ready.current) return;
    if (place.current) wanted.current = { b: place.current.b, r: place.current.r };
    jumpTo(wanted.current);
    recordRef.current();
  }, [view.mode, view.size, view.line, view.width, view.font, view.justify, box.w, box.h, jumpTo]);

  // Leaving the reader, or the app going to the background, saves at once.
  const storeRef = useRef(store);
  storeRef.current = store;
  useEffect(() => {
    const pending = timers.current;
    const flush = () => { if (document.visibilityState === 'hidden') storeRef.current(true); };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
      clearTimeout(pending.local); clearTimeout(pending.account);
      storeRef.current(true);
    };
  }, []);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener('fullscreenchange', onFull);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  // ── Moving ────────────────────────────────────────────────────────────────
  const goChapter = useCallback((index, target = { b: 0, r: 0 }) => {
    if (!book || index < 0 || index >= book.chapters.length) return;
    settling.current = 0;
    wanted.current = target;
    if (index === chapter) { jumpTo(target); recordRef.current(); } else setChapter(index);
  }, [book, chapter, jumpTo]);

  const last = !!book && chapter >= book.chapters.length - 1;
  const turn = useCallback((delta) => {
    const host = scrollRef.current;
    if (!host || !book) return;
    settling.current = 0;
    if (paged) {
      const step = host.clientWidth + GAP;
      const of = Math.round((host.scrollWidth + GAP) / step);
      const at = Math.round(Math.abs(host.scrollLeft) / step) + delta;
      if (at < 0) { goChapter(chapter - 1, { end: true }); return; }
      if (at >= of) {
        if (last) setPanel('end'); else goChapter(chapter + 1);
        return;
      }
      host.scrollTo({ left: (rtl ? -1 : 1) * at * step, behavior: 'auto' });
      textRef.current?.animate?.([{ opacity: 0.35, transform: `translateX(${(rtl ? -1 : 1) * delta * 18}px)` }, { opacity: 1, transform: 'none' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200, easing: 'ease-out' });
      recordRef.current();
    } else host.scrollBy({ top: delta * host.clientHeight * 0.88, behavior: 'smooth' });
  }, [book, chapter, goChapter, last, paged, rtl]);

  const close = useCallback(() => onClose?.(), [onClose]);
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  };

  useEffect(() => {
    if (panel) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea')) return;
      const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
      const back = rtl ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === 'Escape') { if (!document.fullscreenElement) close(); } else if (e.key === forward) { if (paged) turn(1); else goChapter(chapter + 1); } else if (e.key === back) { if (paged) turn(-1); else goChapter(chapter - 1); } else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey && !e.target.closest?.('button, a'))) turn(1);
      else if (e.key === 'PageUp') turn(-1);
      else if (paged && e.key === 'ArrowDown') turn(1);
      else if (paged && e.key === 'ArrowUp') turn(-1);
      else if (!paged && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) scrollRef.current?.scrollBy({ top: e.key === 'ArrowDown' ? 90 : -90 });
      else if (e.key === 'f' || e.key === 'F') toggleFull();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [panel, paged, rtl, turn, goChapter, chapter, close]);

  // Double tap hides and shows the bars, exactly like the manga reader. In page
  // mode one tap on either side turns the page.
  const press = useRef(null);
  const lastTap = useRef(0);
  const onPointerDown = (e) => { press.current = fromScreenEdge(e) ? null : { x: e.clientX, y: e.clientY, at: Date.now() }; settling.current = 0; };
  const onPointerUp = (e) => {
    const from = press.current;
    press.current = null;
    if (!from || window.getSelection?.()?.toString()) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (paged && e.pointerType !== 'mouse' && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      turn((dx < 0) === rtl ? -1 : 1);
      return;
    }
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10 || Date.now() - from.at > 450) return;
    const link = e.target.closest?.('a[data-path]');
    if (link) { followLink(link); return; }
    if (e.target.closest?.('button')) return;
    const width = rootRef.current?.clientWidth || window.innerWidth;
    if (paged && (e.clientX < width * 0.28 || e.clientX > width * 0.72)) {
      turn((e.clientX > width / 2) === rtl ? -1 : 1);
      return;
    }
    const now = Date.now();
    if (now - lastTap.current < 320) { lastTap.current = 0; setUi((on) => !on); } else lastTap.current = now;
  };
  const followLink = (link) => {
    const to = book?.chapterAt(link.dataset.path);
    if (to != null) goChapter(to, link.dataset.anchor ? { anchor: link.dataset.anchor } : { b: 0, r: 0 });
  };

  const percent = seek ?? bookPercent(sizes, chapter, ratio);
  const seekName = seek != null && book ? chapterName(placeAtPercent(sizes, seek).chapter) : '';
  const finishSeek = () => {
    if (seek == null) return;
    const to = placeAtPercent(sizes, seek);
    setSeek(null);
    goChapter(to.chapter, { b: 0, r: to.ratio });
  };

  const toc = useMemo(() => {
    if (!book) return [];
    const rows = book.toc.map((row, i) => ({ ...row, key: i, title: row.title || t('novel.part', { n: row.chapter + 1 }) }));
    const q = query.trim().toLowerCase();
    return q ? rows.filter((row) => row.title.toLowerCase().includes(q)) : rows;
  }, [book, query, t]);
  const currentRow = useMemo(() => {
    let hit = -1;
    for (const row of toc) if (row.chapter <= chapter) hit = row.key;
    return hit;
  }, [toc, chapter]);

  const short = box.h < 480;
  const bar = 'absolute inset-x-0 z-20 text-white';
  const round = 'grid h-11 w-11 flex-shrink-0 place-items-center rounded-full transition-colors hover:bg-white/10 active:scale-90 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
  const Prev = uiDir === 'rtl' ? ChevronRight : ChevronLeft;
  const Next = uiDir === 'rtl' ? ChevronLeft : ChevronRight;
  const heading = title || meta.title;

  const endCard = (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center" style={{ fontFamily: FONTS.sans }} dir={uiDir}>
      <ZordMark light={theme.light && !paged} />
      {last && <p className="text-lg font-black">{t('novel.finished')}</p>}
      {!last && <button type="button" onClick={() => goChapter(chapter + 1)} className="flex min-h-12 items-center gap-2 rounded-2xl bg-primary px-6 text-sm font-black text-primary-foreground active:scale-95">{t('novel.next')} <Next size={18} /></button>}
      {last && nextBook && <button type="button" onClick={() => onNextBook(nextBook)} className="min-h-12 max-w-full rounded-2xl bg-primary px-6 text-sm font-black text-primary-foreground active:scale-95"><span className="line-clamp-2"><bdi>{nextBook.title}</bdi></span></button>}
      {last && !nextBook && onFinish && <button type="button" onClick={onFinish} className="flex min-h-12 items-center gap-2 rounded-2xl bg-primary px-6 text-sm font-black text-primary-foreground active:scale-95"><Check size={18} /> {t('novel.markCompleted')}</button>}
    </div>
  );

  return createPortal(
    <div ref={rootRef} className="novel-reader fixed inset-0 z-[180] overflow-hidden" dir={uiDir} role="dialog" aria-modal="true" aria-label={heading}
      style={{ background: theme.bg, color: theme.ink }}>
      {/* The whole screen listens, so the empty sides of a wide window turn pages too. */}
      <div className="absolute inset-0" style={paged ? { touchAction: 'none' } : undefined}
        onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { press.current = null; }}
        onWheel={(e) => { settling.current = 0; if (paged && Math.abs(e.deltaY) > 20 && Date.now() - (timers.current.wheel || 0) > 350) { timers.current.wheel = Date.now(); turn(e.deltaY > 0 ? 1 : -1); } }}>
      <div ref={scrollRef} data-novel-scroll dir={dir}
        onScroll={() => { cancelAnimationFrame(timers.current.frame); timers.current.frame = requestAnimationFrame(() => recordRef.current()); }}
        className={paged ? 'absolute overflow-hidden' : 'absolute inset-0 overflow-y-auto overscroll-contain'}
        style={paged ? {
          // Even space on both sides, so every turn lands exactly on a page.
          insetBlock: 'max(64px, calc(env(safe-area-inset-top) + 52px)) max(76px, calc(env(safe-area-inset-bottom) + 64px))',
          width: Math.min(WIDTHS[view.width], box.w - 40), left: '50%', transform: 'translateX(-50%)', touchAction: 'none',
        } : undefined}>
        <div className={paged ? 'h-full' : 'mx-auto px-5 sm:px-8'}
          style={paged ? { height: '100%' } : { maxWidth: WIDTHS[view.width], paddingTop: 'calc(env(safe-area-inset-top) + 88px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 110px)' }}>
          <div ref={textRef} lang={rtl ? 'ar' : undefined} className={`novel-text ${view.justify ? 'novel-justify' : ''}`}
            style={{
              fontFamily: FONTS[view.font], fontSize: view.size, lineHeight: view.line, '--novel-page': `${box.h - 150}px`,
              ...(paged ? { height: '100%', columnWidth: `${Math.min(WIDTHS[view.width], box.w - 40)}px`, columnGap: GAP, columnFill: 'auto' } : null),
            }} />
          {!paged && !loading && !error && endCard}
        </div>
      </div>
      </div>

      {loading && <PlayerLoader light={theme.light} text={t('novel.opening')} dir={uiDir} />}
      {error && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 px-8 text-center">
          <p className="text-base font-black">{t(`novel.error.${error}`)}</p>
          <button type="button" onClick={close} className="min-h-12 rounded-2xl bg-primary px-6 text-sm font-black text-primary-foreground">{t('novel.back')}</button>
        </div>
      )}
      {!error && <ZordMark small light={theme.light} className="absolute bottom-[calc(env(safe-area-inset-bottom)+10px)] left-1/2 z-[5] -translate-x-1/2" />}

      <AnimatePresence>
        {ui && (
          <motion.div key="top" initial={{ y: -70, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -70, opacity: 0 }} transition={HUD_EASE}
            className={`${bar} top-0 bg-[#121214]/95 pt-[env(safe-area-inset-top)]`}>
            <div className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-2">
              <button type="button" onClick={close} aria-label={t('novel.back')} className={round}><X size={20} /></button>
              <div className="min-w-0 flex-1 px-1">
                <p className="truncate text-[14px] font-black"><bdi>{heading}</bdi></p>
                {book && <p className="truncate text-[12px] text-white/60"><bdi>{chapterName(chapter)}</bdi></p>}
              </div>
              <button type="button" disabled={!book} onClick={() => { setQuery(''); setPanel('toc'); }} aria-label={t('novel.contents')} className={round}><List size={20} /></button>
              <button type="button" onClick={() => setPanel('view')} aria-label={t('novel.view')} className={round}><Settings size={19} /></button>
              {document.fullscreenEnabled && <button type="button" onClick={toggleFull} aria-label={t('novel.fullscreen')} className={`${round} hidden sm:grid`}>{full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>}
            </div>
          </motion.div>
        )}
        {ui && book && !error && (
          <motion.div key="dock" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={HUD_EASE}
            className={`${bar} bottom-0 bg-[#121214]/95 pb-[env(safe-area-inset-bottom)]`}>
            {seekName && <p className="mx-auto -mt-9 mb-2 w-fit max-w-[80%] truncate rounded-full bg-black/85 px-3 py-1 text-[12px] font-bold"><bdi>{seekName}</bdi></p>}
            <div className={`mx-auto flex max-w-5xl items-center gap-1 px-2 ${short ? 'h-12' : 'h-16'}`}>
              <button type="button" disabled={chapter === 0} onClick={() => goChapter(chapter - 1)} aria-label={t('novel.previous')} className={`${round} text-primary`}><Prev size={22} /></button>
              <div className="relative flex h-11 flex-1 items-center" dir={dir}>
                <span className="absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-primary" style={{ width: `${percent}%` }} /></span>
                <span className="absolute h-4 w-4 rounded-full bg-primary shadow" style={{ insetInlineStart: `calc(${percent}% - ${percent * 0.16}px)` }} />
                <input type="range" min={0} max={100} step={0.1} value={percent} dir={dir} aria-label={t('novel.position')} aria-valuetext={`${Math.round(percent)}%`}
                  onChange={(e) => setSeek(Number(e.target.value))} onPointerUp={finishSeek} onKeyUp={finishSeek} onBlur={finishSeek}
                  className="absolute inset-0 h-full w-full cursor-pointer touch-none opacity-0" />
              </div>
              <span className="w-14 flex-shrink-0 text-center text-[12px] font-black tabular-nums" dir="ltr">{paged && seek == null ? `${page.at + 1} / ${page.of}` : `${Math.round(percent)}%`}</span>
              <button type="button" disabled={last} onClick={() => goChapter(chapter + 1)} aria-label={t('novel.next')} className={`${round} text-primary`}><Next size={22} /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Sheet open={panel === 'toc'} side={box.w >= 900} dir={uiDir} title={t('novel.contents')} hint={heading} closeLabel={t('novel.close')} onClose={() => setPanel(null)}>
        {book && book.toc.length > 12 && (
          <label className="mx-4 my-2 flex h-11 items-center gap-2 rounded-xl bg-white/[0.07] px-3">
            <Search size={15} className="text-white/50" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('novel.searchContents')} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/40" dir="auto" />
          </label>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
          {toc.map((row) => (
            <button key={row.key} type="button" ref={row.key === currentRow ? (el) => el?.scrollIntoView({ block: 'center' }) : undefined}
              onClick={() => { setPanel(null); goChapter(row.chapter, row.anchor ? { anchor: row.anchor } : { b: 0, r: 0 }); }}
              className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-[13.5px] ${row.key === currentRow ? 'bg-primary/15 font-black text-white' : 'font-medium text-white/80 hover:bg-white/[0.06]'}`}
              style={{ paddingInlineStart: 12 + Math.min(3, row.depth) * 16 }}>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><bdi>{row.title}</bdi></span>
              {row.key === currentRow && <Check size={16} className="flex-shrink-0 text-primary" />}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={panel === 'view'} side={box.w >= 900 || short} dir={uiDir} title={t('novel.view')} closeLabel={t('novel.close')} onClose={() => setPanel(null)}>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">
          <Choice label={t('novel.mode')} value={view.mode} onChange={(mode) => setView({ mode })} options={[{ value: 'scroll', label: t('novel.mode.scroll') }, { value: 'pages', label: t('novel.mode.pages') }]} />
          <Choice label={t('novel.theme')} value={view.theme} onChange={(value) => setView({ theme: value })}
            options={Object.entries(THEMES).map(([value, look]) => ({ value, label: t(`novel.theme.${value}`), style: { background: look.bg, color: look.ink } }))} />
          <Stepper label={t('novel.size')} value={view.size} text={view.size} min={14} max={34} step={1} onChange={(size) => setView({ size })} less={t('novel.less')} more={t('novel.more')} />
          <Stepper label={t('novel.line')} value={view.line} text={view.line.toFixed(1)} min={1.3} max={2.6} step={0.1} onChange={(line) => setView({ line })} less={t('novel.less')} more={t('novel.more')} />
          <Choice label={t('novel.font')} value={view.font} onChange={(font) => setView({ font })} options={['serif', 'sans'].map((value) => ({ value, label: t(`novel.font.${value}`), style: { fontFamily: FONTS[value] } }))} />
          <Choice label={t('novel.width')} value={view.width} onChange={(width) => setView({ width })} options={Object.keys(WIDTHS).map((value) => ({ value, label: t(`novel.width.${value}`) }))} />
          <Choice label={t('novel.align')} value={view.justify} onChange={(justify) => setView({ justify })} options={[{ value: false, label: t('novel.align.natural') }, { value: true, label: t('novel.align.justify') }]} />
          <p className="pt-2 text-[12px] leading-relaxed text-white/50">{paged ? t('novel.hint.pages') : t('novel.hint.scroll')}</p>
        </div>
      </Sheet>
      <Sheet open={panel === 'end'} side={false} dir={uiDir} title={t('novel.finished')} hint={heading} closeLabel={t('novel.close')} onClose={() => setPanel(null)}>{endCard}</Sheet>
    </div>,
    document.body,
  );
}
