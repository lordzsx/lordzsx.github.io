/**
 * MangaReader v2 — Manga / Manhwa / Manhua Reader Engine
 *
 * Features:
 * - MangaDex API for real chapter images
 * - Sequential image loading (one-by-one, never bulk)
 * - Smart memory management: unloads pages >5 screens away
 * - Vertical scroll only (forced, no user override)
 * - Automatic image retry on failure (up to 3 attempts)
 * - Progress tracking per chapter
 * - UI auto-hide with interaction restore
 * - Cinema mode (hides nav automatically)
 * - Keyboard: ESC → close, ← → chapter nav
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// Reader background chosen in Settings (zord_manga_bg)
const readerBg = () => { try { return localStorage.getItem('zord_manga_bg') || '#000000'; } catch { return '#000000'; } };
import { X, ChevronRight, ChevronLeft, BookOpen, Loader2, AlertCircle, RefreshCw } from 'lucide-react';

// ─── Sequential Image Loader ──────────────────────────────────────────────────
// Requests one image at a time; the next starts after the current resolves.
// Returns [loaded Set, triggerLoad fn] — parent decides what to render.

function useSequentialLoader(urls) {
  const [loaded, setLoaded]     = useState(new Set());
  const [failed, setFailed]     = useState(new Map()); // url -> retry count
  const pendingRef              = useRef(false);
  const queueRef                = useRef([]);

  useEffect(() => {
    setLoaded(new Set());
    setFailed(new Map());
    pendingRef.current = false;
    queueRef.current = urls.slice();
    loadNext();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urls.join(',')]);

  function loadNext() {
    if (pendingRef.current || queueRef.current.length === 0) return;
    const url = queueRef.current.shift();
    pendingRef.current = true;

    const img = new window.Image();
    img.referrerPolicy = 'no-referrer';
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setLoaded(prev => new Set([...prev, url]));
      pendingRef.current = false;
      loadNext();
    };
    img.onerror = () => {
      setFailed(prev => {
        const next = new Map(prev);
        const retries = (prev.get(url) || 0) + 1;
        next.set(url, retries);
        if (retries < 3) {
          // re-queue for retry
          queueRef.current.unshift(url);
        } else {
          // give up, mark as loaded to unblock queue
          setLoaded(p => new Set([...p, url]));
        }
        return next;
      });
      pendingRef.current = false;
      loadNext();
    };
    img.src = url;
  }

  return { loaded, failed };
}

// ─── MangaReader ──────────────────────────────────────────────────────────────
export default function MangaReader({
  pages       = [],        // image URLs for current chapter
  loading     = false,     // chapter pages still being fetched
  error       = null,      // string error message
  chapterTitle = '',
  totalChapters = null,
  currentChapter = null,
  onClose,
  onNextChapter,
  onPrevChapter,
  onRetry,
  onPageChange,
}) {
  const containerRef  = useRef(null);
  const uiTimerRef    = useRef(null);

  const [showUI, setShowUI]         = useState(true);
  const [currentPage, setCurrentPage] = useState(0);

  const { loaded, failed } = useSequentialLoader(pages);

  // ── UI auto-hide ────────────────────────────────────────────────────────────
  const touchUI = useCallback(() => {
    setShowUI(true);
    clearTimeout(uiTimerRef.current);
    uiTimerRef.current = setTimeout(() => setShowUI(false), 3500);
  }, []);

  useEffect(() => { touchUI(); return () => clearTimeout(uiTimerRef.current); }, [touchUI]);

  // Reset page on chapter change
  useEffect(() => {
    setCurrentPage(0);
    containerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [pages]);

  // ── Page tracking via IntersectionObserver ──────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || pages.length === 0) return;
    const els = containerRef.current.querySelectorAll('[data-page]');
    if (!els.length) return;
    const obs = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          const idx = parseInt(e.target.getAttribute('data-page'));
          setCurrentPage(idx);
          onPageChange?.(idx);
        }
      });
    }, { root: containerRef.current, threshold: 0.35 });
    els.forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, [pages, loaded.size, onPageChange]);

  // ── Cinema mode: hide nav ───────────────────────────────────────────────────
  useEffect(() => {
    const nav = document.getElementById('zord-layout-nav');
    if (nav) nav.style.display = 'none';
    return () => { if (nav) nav.style.display = ''; };
  }, []);

  // ── Keyboard shortcuts ──────────────────────────────────────────────────────
  useEffect(() => {
    const h = e => {
      if (e.key === 'Escape')     onClose?.();
      if (e.key === 'ArrowRight') onPrevChapter?.();
      if (e.key === 'ArrowLeft')  onNextChapter?.();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose, onNextChapter, onPrevChapter]);

  const progress = pages.length > 0 ? Math.round(((currentPage + 1) / pages.length) * 100) : 0;
  const loadedCount = loaded.size;
  const totalPages  = pages.length;

  // ── Loading state ───────────────────────────────────────────────────────────
  if (loading) return (
    <ReaderShell onClose={onClose}>
      <div className="flex-1 flex flex-col items-center justify-center gap-4">
        <Loader2 size={32} className="text-primary animate-spin" />
        <p className="text-white/60 text-sm">جاري تحميل الفصل...</p>
      </div>
    </ReaderShell>
  );

  // ── Error state ─────────────────────────────────────────────────────────────
  if (error) return (
    <ReaderShell onClose={onClose}>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
        <AlertCircle size={40} className="text-orange-400" />
        <div>
          <p className="text-white/80 font-bold mb-1">تعذّر تحميل الفصل</p>
          <p className="text-white/40 text-xs">{error}</p>
        </div>
        <div className="flex gap-2">
          {onRetry && (
            <button onClick={onRetry} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-black text-xs font-bold">
              <RefreshCw size={12} /> إعادة المحاولة
            </button>
          )}
          {onPrevChapter && (
            <button onClick={onPrevChapter} className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold">
              الفصل السابق
            </button>
          )}
        </div>
      </div>
    </ReaderShell>
  );

  // ── Empty state ─────────────────────────────────────────────────────────────
  if (pages.length === 0) return (
    <ReaderShell onClose={onClose}>
      <div className="flex-1 flex flex-col items-center justify-center gap-4">
        <BookOpen size={40} className="text-white/20" />
        <p className="text-white/50 text-sm">لا توجد صفحات متاحة لهذا الفصل</p>
        {onRetry && (
          <button onClick={onRetry} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-muted/30 text-white text-xs font-bold">
            <RefreshCw size={12} /> إعادة المحاولة
          </button>
        )}
        <button onClick={onClose} className="text-primary text-xs">رجوع</button>
      </div>
    </ReaderShell>
  );

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col select-none" style={{ background: readerBg() }}
      onClick={touchUI}
      onTouchStart={touchUI}
    >
      {/* ── Top Bar ── */}
      <AnimatePresence>
        {showUI && (
          <motion.div
            initial={{ y: -64, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -64, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/95 via-black/60 to-transparent"
          >
            <button onClick={onClose} className="p-2 rounded-full bg-white/10 active:bg-white/20">
              <X size={18} className="text-white" />
            </button>
            <div className="text-center flex-1 px-3">
              <p className="text-white text-xs font-bold line-clamp-1">{chapterTitle}</p>
              <p className="text-white/45 text-[10px]">
                صفحة {currentPage + 1} / {totalPages}
                {loadedCount < totalPages && (
                  <span className="mr-1 text-primary/80"> · يُحمَّل {loadedCount}/{totalPages}</span>
                )}
              </p>
            </div>
            {currentChapter && totalChapters && (
              <span className="text-[10px] text-white/40 font-bold whitespace-nowrap">
                {currentChapter}/{totalChapters}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Vertical Scroll Viewport (FORCED — no option to change) ── */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden"
        style={{ scrollBehavior: 'smooth', overscrollBehavior: 'contain' }}
      >
        <div className="max-w-2xl mx-auto pt-12 pb-2">
          {pages.map((url, idx) => {
            const isLoaded  = loaded.has(url);
            const hasFailed = (failed.get(url) || 0) >= 3;
            // Memory management: only render DOM for pages within 8 slots of current
            const inRange = Math.abs(idx - currentPage) <= 8;

            return (
              <div
                key={idx}
                data-page={idx}
                className="relative w-full"
                style={{ minHeight: inRange ? undefined : 500 }}
              >
                {inRange && isLoaded ? (
                  <img
                    src={url}
                    alt={`صفحة ${idx + 1}`}
                    className="w-full h-auto block"
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    crossOrigin="anonymous"
                  />
                ) : inRange && hasFailed ? (
                  <div className="w-full flex flex-col items-center justify-center gap-2 bg-[#1a1a1a]" style={{ minHeight: 300 }}>
                    <AlertCircle size={24} className="text-orange-400/50" />
                    <span className="text-[10px] text-white/30">صفحة {idx + 1} — تعذّر التحميل</span>
                  </div>
                ) : inRange ? (
                  <div className="w-full flex items-center justify-center bg-black/40" style={{ minHeight: 400 }}>
                    <Loader2 size={18} className="text-white/20 animate-spin" />
                  </div>
                ) : (
                  /* Distant page placeholder — memory-safe */
                  <div className="w-full bg-black/30" style={{ minHeight: 500 }} />
                )}
                {/* Page number watermark */}
                {inRange && isLoaded && (
                  <div className="text-center py-1">
                    <span className="text-[8px] text-white/15 font-mono">{idx + 1}</span>
                  </div>
                )}
              </div>
            );
          })}

          {/* Chapter nav footer */}
          <div className="flex items-center justify-between px-5 py-10 gap-3">
            <button
              onClick={onPrevChapter}
              disabled={!onPrevChapter}
              className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/8 text-white text-sm font-bold disabled:opacity-25 border border-white/10"
            >
              <ChevronRight size={16} /> السابق
            </button>
            <div className="text-center">
              <span className="text-white/30 text-[10px] block">{progress}% مقروء</span>
              <span className="text-white/20 text-[9px]">{loadedCount}/{totalPages} محمّل</span>
            </div>
            <button
              onClick={onNextChapter}
              disabled={!onNextChapter}
              className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-primary text-black text-sm font-bold disabled:opacity-25"
            >
              التالي <ChevronLeft size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Bottom Progress Bar ── */}
      <AnimatePresence>
        {showUI && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute bottom-0 left-0 right-0 px-4 pb-6 pt-8 bg-gradient-to-t from-black/90 to-transparent pointer-events-none"
          >
            <div className="h-1 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            {/* Chapter navigation (tappable area in bottom bar) */}
            <div className="flex justify-between mt-2 pointer-events-auto">
              {onPrevChapter && (
                <button onClick={onPrevChapter} className="text-[10px] text-white/40 hover:text-white transition-colors px-2">
                  ← السابق
                </button>
              )}
              {onNextChapter && (
                <button onClick={onNextChapter} className="text-[10px] text-primary/80 hover:text-primary font-bold transition-colors px-2 mr-auto">
                  التالي →
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Shell for loading/error/empty states ─────────────────────────────────────
function ReaderShell({ children, onClose }) {
  return (
    <div className="fixed inset-0 z-[80] flex flex-col" style={{ background: readerBg() }}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <button onClick={onClose} className="p-2 rounded-full bg-white/10">
          <X size={18} className="text-white" />
        </button>
      </div>
      {children}
    </div>
  );
}