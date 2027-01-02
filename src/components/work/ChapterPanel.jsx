import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ArrowUpDown, Check, ListChecks, X, BookOpen, PlayCircle, ChevronDown, Tag, ExternalLink, Eye } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { formatRelativeTime, formatReleaseDate } from '@/lib/relativeTime';
import { labelText } from '@/lib/releaseLabels';
import { getCustomLabelMap, setCustomLabel, removeCustomLabel, mergeLabelMaps, LABELS_EVENT } from '@/lib/customLabels';
import { chapterCountCredit } from '@/lib/chapterCount';
import LabelEditor from './LabelEditor';
import ReportProblem from './ReportProblem';

const COMIX_STATUS_KEYS = {
  RELEASING: 'comix.status.releasing',
  FINISHED: 'comix.status.finished',
  HIATUS: 'comix.status.hiatus',
  DISCONTINUED: 'comix.status.hiatus',
};

const TONE = {
  prologue: 'bg-red-500/15 text-red-300 border-red-500/30',
  finale: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
  promo: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  special: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  custom: 'bg-primary/15 text-primary border-primary/35',
};

const chapterNum = (c) => {
  const n = Number(c?.num ?? c?.chapter);
  return Number.isFinite(n) ? n : null;
};

/**
 * The redesigned chapter browser: progress header, search/sort/read filter,
 * and one consistent row per chapter. Shared by MAL-backed works and the
 * AniList/MangaDex-only detail page so both look and behave the same.
 */
export default function ChapterPanel({
  chapters = [],
  marks = new Set(),
  labels = new Map(),
  onOpen,
  onContinue = null,
  onToggleMark,
  onBulkUpTo,
  onClearMarks,
  onIntent = null,
  continueChapter = null,
  latestNumber = null,
  workKey = '',
  workTitle = '',
  cover = '',
  emptyText = '',
  missingCount = 0,
  comix = null,
  officialLinks = [],
  report = null,
  onRetry = null,
}) {
  const { t, lang, dir } = useLang();
  const [q, setQ] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);
  const [readFilter, setReadFilter] = useState('all');
  const [shown, setShown] = useState(80);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkNum, setBulkNum] = useState('');
  const [customLabels, setCustomLabels] = useState(() => getCustomLabelMap('chapter', workKey));
  const [editing, setEditing] = useState(null);
  const sentinel = useRef(null);
  const labelsFor = useMemo(() => mergeLabelMaps(labels, customLabels), [labels, customLabels]);
  const labelOf = (number) => labelsFor.get(String(number)) || null;

  const numbers = useMemo(() => chapters.map(chapterNum).filter((n) => n != null), [chapters]);
  const minCh = numbers.length ? Math.min(...numbers) : 1;
  const maxCh = numbers.length ? Math.max(...numbers) : 1;
  const readCount = chapters.filter((c) => c?.chapter != null && marks.has(String(c.chapter))).length;
  const total = chapters.length;
  const pct = total ? Math.min(100, Math.round((readCount / total) * 100)) : 0;

  // Sort by chapter number first: some sources return newest-first, others
  // oldest-first. Relying on the caller's order made "Newest" show chapter 0
  // at the top on AniList/MangaDex-only pages.
  const indexedChapters = useMemo(() => {
    return chapters
      .map((ch, i) => ({ ch, i }))
      .sort((a, b) => {
        const an = chapterNum(a.ch);
        const bn = chapterNum(b.ch);
        if (an == null && bn == null) return a.i - b.i;
        if (an == null) return 1;
        if (bn == null) return -1;
        return an - bn || a.i - b.i;
      });
  }, [chapters]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const ordered = newestFirst ? [...indexedChapters].reverse() : indexedChapters;
    return ordered.filter(({ ch }) => {
      const n = chapterNum(ch);
      const read = ch?.chapter != null && marks.has(String(ch.chapter));
      if (readFilter === 'read' && !read) return false;
      if (readFilter === 'unread' && read) return false;
      if (!needle) return true;
      return String(ch?.chapter ?? '').startsWith(needle)
        || (ch?.title || '').toLowerCase().includes(needle)
        || (labelOf(ch?.chapter) ? labelText(labelOf(ch?.chapter), lang).toLowerCase().includes(needle) : false);
    });
  }, [indexedChapters, newestFirst, q, readFilter, marks, labelsFor, lang]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return undefined;
    const ob = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) setShown((n) => n + 120);
    }, { rootMargin: '600px' });
    ob.observe(el);
    return () => ob.disconnect();
  }, [filtered.length]);

  useEffect(() => { setShown(80); }, [q, readFilter, newestFirst]);

  useEffect(() => {
    setCustomLabels(getCustomLabelMap('chapter', workKey));
    const onLabels = (e) => {
      if (!e.detail || (String(e.detail.workKey ?? '') === String(workKey ?? '') && e.detail.unit === 'chapter')) {
        setCustomLabels(getCustomLabelMap('chapter', workKey));
      }
    };
    window.addEventListener(LABELS_EVENT, onLabels);
    return () => window.removeEventListener(LABELS_EVENT, onLabels);
  }, [workKey]);

  const contNum = continueChapter?.chapter ?? continueChapter?.number;
  const lastRead = useMemo(
    () => Math.max(0, ...[...marks].map((n) => Number(n)).filter((n) => Number.isFinite(n))),
    [marks],
  );
  const creditUrl = useMemo(() => chapterCountCredit(workKey, workTitle), [workKey, workTitle, latestNumber]);
  const comixNumber = Number(comix?.number) || 0;
  const leftToRead = comixNumber ? Math.max(0, comixNumber - lastRead) : null;
  const comixStatus = comix?.status && COMIX_STATUS_KEYS[comix.status] ? t(COMIX_STATUS_KEYS[comix.status]) : '';
  const bulkValue = Math.max(0, Math.min(maxCh, parseInt(bulkNum, 10) || 0));

  const openChapter = (ch, index) => onOpen?.(ch, index);
  const isContinue = (ch) => contNum != null && String(ch?.chapter) === String(contNum);

  return (
    <section dir={dir} className="space-y-3">
      {/* Progress header */}
      <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-b from-white/[0.055] to-white/[0.02] p-3.5">
        <div className="flex items-start gap-3">
          {cover && (
            <img src={cover} alt="" className="w-12 h-16 rounded-lg object-cover border border-white/10 flex-shrink-0" loading="lazy" decoding="async" />
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen size={14} className="text-primary flex-shrink-0" />
              <p className="text-[13px] font-black text-white truncate">{t('animeDetail.chapters.pageTitle')}</p>
              {latestNumber != null ? (
                <span className="ms-auto flex-shrink-0 rounded-full bg-primary/15 border border-primary/30 text-primary text-[9.5px] font-black px-2 py-0.5">
                  {t('animeDetail.chapters.latest')} {latestNumber}
                </span>
              ) : null}
            </div>
            {workTitle && <p className="text-[10.5px] text-white/40 truncate mt-0.5" dir="auto">{workTitle}</p>}
            <div className="flex items-center gap-3 mt-2 text-[10px] font-bold">
              <span className="text-white/65">{t('animeDetail.chapters.totalShort', { n: total })}</span>
              <span className="text-emerald-400">{t('animeDetail.chapters.readShort', { n: readCount })}</span>
              <span className="text-white/40">{t('animeDetail.chapters.leftShort', { n: Math.max(0, total - readCount) })}</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-primary to-amber-400 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-3">
          {contNum != null ? (
            <button
              type="button"
              onClick={() => {
                if (onContinue) { onContinue(); return; }
                const idx = chapters.findIndex((c) => String(c?.chapter ?? c?.num) === String(contNum));
                if (idx >= 0) { openChapter(chapters[idx], idx); return; }
                // The saved number is gone from the list: never leave the tap
                // doing nothing. Open the nearest usable chapter instead.
                const fallback = chapters.find((c) => c?.availability === 'in-app' && !c?.gap)
                  ? chapters.findIndex((c) => c?.availability === 'in-app' && !c?.gap)
                  : chapters.length ? 0 : -1;
                if (fallback >= 0) openChapter(chapters[fallback], fallback);
              }}
              className="flex-1 h-9 rounded-xl bg-primary text-primary-foreground text-[11.5px] font-black flex items-center justify-center gap-1.5 active:scale-[0.99]"
            >
              <PlayCircle size={14} /> {t('animeDetail.chapters.continueReading')} • {contNum}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => chapters.length && openChapter(chapters[0], 0)}
              className="flex-1 h-9 rounded-xl bg-primary text-primary-foreground text-[11.5px] font-black flex items-center justify-center gap-1.5 active:scale-[0.99]"
            >
              <BookOpen size={14} /> {t('animeDetail.chapters.startReading')}
            </button>
          )}
          <button
            type="button"
            onClick={() => { setBulkOpen((v) => !v); setBulkNum(String(readCount || '')); }}
            className="h-9 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-[10.5px] font-bold text-white/75 flex items-center gap-1.5"
          >
            <ListChecks size={13} /> {t('animeDetail.chapters.bulkMarkRead')}
          </button>
        </div>
      </div>

      {comixNumber > 0 && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 flex items-center gap-2 flex-wrap">
          <span className="text-[10.5px] font-black text-amber-200">
            {t('animeDetail.chapters.latestOnComix', { n: comixNumber })}
          </span>
          {comixStatus && (
            <span className="rounded-full bg-white/10 border border-white/10 px-1.5 py-0.5 text-[9px] font-bold text-white/70">{comixStatus}</span>
          )}
          {comix?.updatedAt ? (
            <span className="text-[9.5px] text-white/45">{formatRelativeTime(comix.updatedAt, lang)}</span>
          ) : null}
          {leftToRead > 0 && (
            <span className="text-[9.5px] font-bold text-emerald-300">{t('animeDetail.chapters.leftToRead', { n: leftToRead })}</span>
          )}
          {comix?.url && (
            <a
              href={comix.url}
              target="_blank"
              rel="noopener noreferrer"
              className="ms-auto inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[9.5px] font-black text-amber-200 hover:text-amber-100"
            >
              {t('animeDetail.chapters.lastChapterButton')} <ExternalLink size={10} />
            </a>
          )}
        </div>
      )}

      {onRetry && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] ps-3 pe-1.5 py-1.5 text-[12px] text-white/75">
          <span className="min-w-0 flex-1">{t('animeDetail.chapters.pagesNotLoaded')}</span>
          <button type="button" onClick={onRetry} className="min-h-11 rounded-lg px-3 font-black text-primary">{t('animeDetail.chapters.retry')}</button>
        </div>
      )}

      {!onRetry && missingCount > 0 && (
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
          <p className="text-[12px] leading-relaxed text-white/75">
            {t(officialLinks.length ? 'animeDetail.chapters.missingOfficial' : 'animeDetail.chapters.missing', { n: missingCount })}
          </p>
          {officialLinks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {officialLinks.slice(0, 6).map((link) => (
                <a key={link.id || link.url} href={link.url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-[12px] font-bold text-white/85 hover:text-white">
                  <bdi>{link.site}{link.language ? ` (${link.language})` : ''}</bdi> <ExternalLink size={13} aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3">
        {report && <ReportProblem {...report} preset="chapter" />}
        {creditUrl && (
          <a href={creditUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center px-2 text-[12px] text-white/55 underline underline-offset-4 hover:text-white">
            {t('animeDetail.chapters.countCredit')}
          </a>
        )}
      </div>

      {/* Search + sort + read filter */}
      <div className="flex items-center gap-1.5">
        <label className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3 rounded-xl bg-[#161616] border border-white/10">
          <Search size={14} className="text-white/50 flex-shrink-0" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            inputMode="search"
            placeholder={t('animeDetail.chapters.searchPlaceholder', { n: total })}
            className="flex-1 min-w-0 bg-transparent outline-none text-xs text-white placeholder:text-white/45"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label={t('workTitles.close')} className="text-white/40">
              <X size={13} />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={() => setNewestFirst((v) => !v)}
          className="flex items-center gap-1 h-10 px-3 rounded-xl bg-[#161616] border border-white/10 text-white/85 text-[11px] font-bold flex-shrink-0"
        >
          <ArrowUpDown size={13} /> {newestFirst ? t('animeDetail.chapters.newest') : t('animeDetail.chapters.oldest')}
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        {[
          { key: 'all', label: t('animeDetail.chapters.filterAll') },
          { key: 'unread', label: t('animeDetail.chapters.filterUnread') },
          { key: 'read', label: t('animeDetail.chapters.filterRead') },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setReadFilter(f.key)}
            className={`h-7 px-3 rounded-lg text-[10.5px] font-black border transition-colors ${
              readFilter === f.key
                ? 'bg-primary/15 border-primary/35 text-primary'
                : 'bg-white/[0.03] border-white/10 text-white/50'
            }`}
          >
            {f.label}
          </button>
        ))}
        <span className="ms-auto text-[10px] text-white/35">{filtered.length}</span>
      </div>

      {bulkOpen && (
        <div className="rounded-xl bg-[#161616] border border-white/10 p-2.5 space-y-2">
          <div className="flex items-center gap-1.5">
            <input
              value={bulkNum}
              onChange={(e) => setBulkNum(e.target.value.replace(/[^\d]/g, ''))}
              inputMode="numeric"
              placeholder={t('animeDetail.chapters.bulkPlaceholder', { min: minCh, max: maxCh })}
              className="flex-1 h-9 rounded-lg bg-white/[0.06] border border-white/10 px-3 text-xs text-white outline-none placeholder:text-white/30"
            />
            <button
              type="button"
              onClick={() => { if (bulkValue) onBulkUpTo?.(bulkValue); setBulkOpen(false); }}
              disabled={!bulkValue}
              className="h-9 px-3 rounded-lg bg-primary text-primary-foreground text-[11px] font-black disabled:opacity-35"
            >
              {t('animeDetail.chapters.bulkDoneUpTo', { n: bulkValue || '…' })}
            </button>
            <button type="button" onClick={() => setBulkOpen(false)} aria-label={t('workTitles.close')} className="w-9 h-9 rounded-lg bg-white/[0.06] text-white/60 flex items-center justify-center">
              <X size={14} />
            </button>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => { onBulkUpTo?.(maxCh); setBulkOpen(false); }}
              className="flex-1 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-[10.5px] font-bold"
            >
              {t('animeDetail.chapters.bulkAllDone')}
            </button>
            <button
              type="button"
              onClick={() => { onClearMarks?.(); setBulkOpen(false); }}
              className="flex-1 h-8 rounded-lg bg-white/[0.05] border border-white/10 text-white/55 text-[10.5px] font-bold"
            >
              {t('animeDetail.chapters.bulkClearAll')}
            </button>
          </div>
        </div>
      )}

      {/* Rows */}
      <div className="space-y-1.5">
        {filtered.slice(0, shown).map(({ ch, i }) => {
          const num = ch?.chapter ?? ch?.num;
          const label = labelOf(num);
          const read = ch?.chapter != null && marks.has(String(ch.chapter));
          const cont = isContinue(ch);
          const isLatest = latestNumber != null && String(num) === String(latestNumber);
          const released = ch?.publishAt || ch?.releasedAt || ch?.readableAt;
          const hasPages = ch?.pages > 0 && !ch?.externalUrl;
          const availability = ch?.availability || (hasPages ? 'in-app' : ch?.externalUrl ? 'official' : 'unavailable');
          return (
            <div
              key={ch?.id ?? `${num}-${i}`}
              className={`group flex items-center gap-2 ps-3 pe-2 h-[52px] rounded-xl border transition-colors ${
                cont ? 'border-primary/55 bg-primary/[0.045]'
                  : isLatest ? 'border-amber-400/30 bg-amber-400/[0.035]'
                    : 'border-white/[0.055] bg-[#121212]'
              }`}
            >
              <button type="button" onClick={() => openChapter(ch, i)} onPointerEnter={() => onIntent?.(ch, i)} onTouchStart={() => onIntent?.(ch, i)} onFocus={() => onIntent?.(ch, i)} className="flex-1 min-w-0 h-full flex items-center justify-between gap-3 text-start">
                <span className="min-w-0 flex-shrink-0 text-end">
                  <span className={`block text-[12px] font-black tabular-nums ${read ? 'text-white/45' : 'text-white/90'}`}>
                    {t('animeDetail.chapterWord')} {num ?? '—'}
                  </span>
                  {label && (
                    <span className={`mt-0.5 inline-block max-w-[128px] truncate rounded px-1 py-0.5 text-[8px] font-black border ${TONE[label.tone] || TONE.special}`}>
                      {labelText(label, lang)}
                    </span>
                  )}
                  {cont && !label && <span className="mt-0.5 block text-[8px] font-black text-primary">{t('animeDetail.chapters.continueReading')}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[11.5px] truncate ${read ? 'text-white/35' : 'text-white/55'}`} dir="auto">
                    {ch?.title || (released ? formatRelativeTime(released, lang) : '')}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 min-w-0 text-[9px] text-white/30">
                    {ch?.title && released && <span className="flex-shrink-0">{formatRelativeTime(released, lang)}</span>}
                    {ch?.title && released && <span className="flex-shrink-0 opacity-60" title={formatReleaseDate(released, lang)}>• {formatReleaseDate(released, lang)}</span>}
                    {ch?.lang && !['ar', 'en'].includes(ch.lang) && <span className="flex-shrink-0 uppercase rounded bg-white/10 px-1">{ch.lang}</span>}
                    {availability === 'official' && (
                      <span className="flex-shrink-0 rounded bg-blue-500/15 border border-blue-400/25 px-1 text-blue-300">
                        {ch?.officialLabel || t('animeDetail.chapters.officialBadge')}
                      </span>
                    )}
                    {availability === 'unavailable' && (
                      <span className="flex-shrink-0 rounded bg-amber-400/10 border border-amber-400/20 px-1 text-amber-300/80">
                        {t('animeDetail.chapters.notAvailableYet')}
                      </span>
                    )}
                  </span>
                </span>
              </button>
              {availability === 'unavailable' && ch?.comixUrl && (
                <a
                  href={ch.comixUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('animeDetail.chapters.openOnComix')}
                  title={t('animeDetail.chapters.openOnComix')}
                  className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 border border-amber-400/25 bg-amber-400/10 text-amber-300/90 hover:text-amber-200 transition-colors"
                >
                  <ExternalLink size={11} />
                </a>
              )}
              {num != null && (
                <button
                  type="button"
                  onClick={() => setEditing({ number: num, value: customLabels.get(String(num)) ? labelText(customLabels.get(String(num)), lang) : '' })}
                  aria-label={t('labels.edit')}
                  title={t('labels.edit')}
                  className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 border border-white/10 bg-white/[0.03] text-white/35 hover:text-primary transition-colors"
                >
                  <Tag size={11} />
                </button>
              )}
              {ch?.chapter != null && (
                <button
                  type="button"
                  onClick={() => onToggleMark?.(ch)}
                  aria-pressed={read}
                  aria-label={read ? t('animeDetail.chapters.read') : t('animeDetail.chapters.unread')}
                  title={read ? t('animeDetail.chapters.read') : t('animeDetail.chapters.unread')}
                  className={`h-11 min-w-11 rounded-2xl flex flex-col items-center justify-center gap-0.5 px-1 flex-shrink-0 transition-all active:scale-90 ${
                    read ? 'bg-emerald-500 text-black' : 'border border-white/25 bg-white/[0.04] text-white/55'
                  }`}
                >
                  {read ? <Check size={16} strokeWidth={3} /> : <Eye size={16} />}
                  <span className="text-[9px] font-black leading-none">{read ? (lang === 'ar' ? 'مقروء' : 'Read') : (lang === 'ar' ? 'علّم' : 'Mark')}</span>
                </button>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="text-center py-8">
            <p className="text-xs text-white/50">{emptyText || t('animeDetail.chapters.noChapterFound')}</p>
            {readFilter !== 'all' && (
              <button type="button" onClick={() => setReadFilter('all')} className="mt-2 text-[11px] font-bold text-primary">
                {t('animeDetail.chapters.filterAll')}
              </button>
            )}
          </div>
        )}
        <div ref={sentinel} className="h-4" />
        {filtered.length > shown && (
          <button
            type="button"
            onClick={() => setShown((n) => n + 120)}
            className="w-full h-9 rounded-xl border border-white/10 bg-white/[0.03] text-[11px] font-bold text-white/60 flex items-center justify-center gap-1"
          >
            <ChevronDown size={13} /> {t('liveGrid.loadMore')}
          </button>
        )}
      </div>

      <LabelEditor
        open={!!editing}
        unit="chapter"
        number={editing?.number}
        value={editing?.value || ''}
        onSave={(text) => setCustomLabel('chapter', workKey, editing?.number, text)}
        onRemove={() => removeCustomLabel('chapter', workKey, editing?.number)}
        onClose={() => setEditing(null)}
      />
    </section>
  );
}
