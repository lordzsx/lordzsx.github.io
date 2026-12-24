import { sheetTransition } from '@/lib/motion';
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { SlidersHorizontal, Search, X, Wand2 } from 'lucide-react';
import { GENRES, GENRE_GROUPS, genreById, genreLabel, genreGroupLabel, WHITELIST_ONLY_GENRES } from '@/lib/genres';
import { canViewAdult } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';

/**
 * The ONE filter used everywhere in My Zord (Discover, Library, Anime, Manga, Favorites…).
 * Same sheet, same look; each page only chooses which facets it exposes.
 *
 * value = { sort, types:[], status, year, season, rating, minScore, genres:[ids], exclude:[ids] }
 */
export const EMPTY_FILTER = { sort: '', types: [], status: '', year: '', season: '', rating: '', minScore: '', genres: [], exclude: [] };

// Static (value, labelKey) pairs -- labelKey is looked up with t() at render
// time so these follow the chosen language; value is the stored filter key.
export const SEASONS = [
  { value: 'winter', labelKey: 'filter.season.winter' }, { value: 'spring', labelKey: 'filter.season.spring' },
  { value: 'summer', labelKey: 'filter.season.summer' }, { value: 'fall', labelKey: 'filter.season.fall' },
];
export const RATINGS = [{ value: 'g', labelKey: 'filter.rating.g' }, { value: 'pg13', label: '13+' }, { value: 'r17', label: '17+' }];
export const SCORES = [{ value: '6', label: '6+' }, { value: '7', label: '7+' }, { value: '8', label: '8+' }, { value: '9', label: '9+' }];
export const DEFAULT_SORTS = [
  { value: 'added_desc', labelKey: 'filter.sort.added_desc' }, { value: 'added_asc', labelKey: 'filter.sort.added_asc' },
  { value: 'az', label: 'A-Z' }, { value: 'za', label: 'Z-A' },
  { value: 'rating', labelKey: 'filter.sort.rating' }, { value: 'popularity', labelKey: 'filter.sort.popularity' },
];
const YEAR_NOW = new Date().getFullYear();
const YEARS = Array.from({ length: YEAR_NOW - 1959 }, (_, i) => String(YEAR_NOW - i));

export const activeCount = (v, defaultSort = '') =>
  (v.sort && v.sort !== defaultSort ? 1 : 0) + v.types.length + (v.status ? 1 : 0) + (v.year ? 1 : 0) + (v.season ? 1 : 0)
  + (v.rating ? 1 : 0) + (v.minScore ? 1 : 0) + v.genres.length + v.exclude.length;

const pill = (on, tone = 'neon') => `px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
  on ? (tone === 'bad' ? 'bg-destructive/15 text-destructive border-destructive/30' : 'bg-neon/15 text-neon border-neon/30') : 'bg-muted/20 text-muted-foreground border-border/30'}`;

function Group({ title, children }) {
  return <div><p className="text-sm font-bold text-foreground mb-3">{title}</p>{children}</div>;
}

export function FilterTrigger({ value, onOpen, defaultSort = '', summary = '', className = '' }) {
  const { t } = useLang();
  const n = activeCount(value, defaultSort);
  return (
    <button onClick={onOpen} aria-label={t('filter.aria')}
      className={`flex items-center gap-2 h-10 px-3 rounded-xl border text-xs font-bold flex-shrink-0 transition-all active:scale-95 ${n ? 'border-neon/40 bg-neon/10 text-neon' : 'border-border/40 bg-muted/20 text-muted-foreground'} ${className}`}>
      <SlidersHorizontal size={14} />
      {summary ? <span className="max-w-[140px] truncate">{summary}</span> : <span>{t('filter.trigger')}</span>}
      {n > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-neon text-primary-foreground text-[10px] flex items-center justify-center font-black">{n}</span>}
    </button>
  );
}

export function FilterChips({ value, onChange, options = {}, defaultSort = '' }) {
  const { t, lang } = useLang();
  const set = (patch) => onChange({ ...value, ...patch });
  const adultAllowed = canViewAdult();
  const labelOf = (opt) => (opt?.labelKey ? t(opt.labelKey) : opt?.label);
  const all = [];
  if (value.sort && value.sort !== defaultSort) all.push([t('filter.sortLabel', { label: labelOf((options.sort || DEFAULT_SORTS).find(s => s.value === value.sort)) || value.sort }), () => set({ sort: defaultSort })]);
  value.types.forEach(ty => all.push([labelOf((options.type || []).find(o => o.value === ty)) || ty, () => set({ types: value.types.filter(x => x !== ty) })]));
  if (value.status) all.push([labelOf((options.status || []).find(o => o.value === value.status)) || value.status, () => set({ status: '' })]);
  if (value.year) all.push([t('filter.yearLabel', { year: value.year }), () => set({ year: '' })]);
  if (value.season) all.push([labelOf(SEASONS.find(s => s.value === value.season)), () => set({ season: '' })]);
  if (value.rating) all.push([labelOf(RATINGS.find(r => r.value === value.rating)), () => set({ rating: '' })]);
  if (value.minScore) all.push([`★ ${value.minScore}+`, () => set({ minScore: '' })]);
  value.genres.forEach(id => {
    if (!adultAllowed && WHITELIST_ONLY_GENRES.includes(id)) return;
    all.push([genreLabel(genreById(id), lang), () => set({ genres: value.genres.filter(x => x !== id) })]);
  });
  value.exclude.forEach(id => {
    if (!adultAllowed && WHITELIST_ONLY_GENRES.includes(id)) return;
    all.push([t('filter.withoutGenre', { genre: genreLabel(genreById(id), lang) }), () => set({ exclude: value.exclude.filter(x => x !== id) })]);
  });
  if (!all.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 mb-3" data-testid="filter-chips">
      {all.map(([label, off], i) => (
        <span key={i} className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-neon/10 text-neon text-[11px] font-medium border border-neon/20">
          {label}<button onClick={off} aria-label={t('filter.remove')} className="text-neon/60 hover:text-neon leading-none"><X size={11} /></button>
        </span>
      ))}
      <button onClick={() => onChange({ ...EMPTY_FILTER, sort: defaultSort })} className="text-[11px] font-bold text-muted-foreground px-2">{t('filter.clearAll')}</button>
    </div>
  );
}

export default function UnifiedFilter({
  open, onClose, value, onChange, defaultSort = '',
  facets = ['sort', 'type', 'status', 'year', 'season', 'rating', 'score', 'genres'],
  options = {}, multiType = false, allowExclude = false, presets = null, resultCount = null,
  availableGenres = null,
}) {
  const { t, lang, dir } = useLang();
  useBodyScrollLock(open);
  const [gq, setGq] = useState('');
  const [gGroup, setGGroup] = useState('all');
  const has = (f) => facets.includes(f);
  const set = (patch) => onChange({ ...value, ...patch });
  const sorts = options.sort || DEFAULT_SORTS;
  const labelOf = (opt) => (opt?.labelKey ? t(opt.labelKey) : opt?.label);
  // Hentai + Erotica appear only after the authorized account unlocks them.
  const allowAdult = canViewAdult();

  const genreList = useMemo(() => {
    const q = gq.trim().toLowerCase();
    return GENRES
      .filter((g) => allowAdult || !WHITELIST_ONLY_GENRES.includes(g.id))
      .filter((g) => (allowAdult && WHITELIST_ONLY_GENRES.includes(g.id))
        || !availableGenres || availableGenres.has(g.id) || value.genres.includes(g.id) || value.exclude.includes(g.id))
      .filter((g) => (gGroup === 'all' || g.group === gGroup) && (!q || g.ar.includes(q) || g.en.toLowerCase().includes(q.toLowerCase())));
  }, [gq, gGroup, availableGenres, value.genres, value.exclude, allowAdult]);

  const toggleType = (v) => set({ types: multiType ? (value.types.includes(v) ? value.types.filter(x => x !== v) : [...value.types, v]) : (value.types[0] === v ? [] : [v]) });
  const tapGenre = (id) => {
    if (value.exclude.includes(id)) return set({ exclude: value.exclude.filter(x => x !== id) });
    set({ genres: value.genres.includes(id) ? value.genres.filter(x => x !== id) : [...value.genres, id] });
  };
  const banGenre = (id) => set({ genres: value.genres.filter(x => x !== id), exclude: value.exclude.includes(id) ? value.exclude.filter(x => x !== id) : [...value.exclude, id] });

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 z-[200]" onClick={onClose} />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={sheetTransition}
            className="zord-sheet fixed bottom-0 left-0 right-0 z-[210] bg-card border-t border-border/40 rounded-t-3xl h-[92vh] flex flex-col overscroll-contain" dir={dir} role="dialog" aria-label={t('filter.aria')} data-testid="unified-filter">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/20 flex-shrink-0">
              <button onClick={() => onChange({ ...EMPTY_FILTER, sort: defaultSort })} className="text-xs text-muted-foreground">{t('filter.reset')}</button>
              <div className="w-10 h-1 rounded-full bg-border" />
              <button onClick={onClose} className="text-xs font-bold text-primary-foreground bg-neon px-4 py-1.5 rounded-xl" data-testid="filter-apply">
                {resultCount != null ? t('filter.showResults', { n: resultCount }) : t('filter.apply')}
              </button>
            </div>
            <div className="overflow-y-auto overscroll-contain flex-1 p-5 space-y-6 pb-16">
              {presets && (
                <div>
                  <p className="text-base font-black text-foreground flex items-center gap-2 mb-3"><Wand2 size={17} className="text-neon" /> {t('filter.readyPresets')}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {presets.map(p => (
                      <button key={p.label} onClick={() => onChange({ ...EMPTY_FILTER, sort: defaultSort, ...p.apply })}
                        className="rounded-2xl border border-border/40 bg-muted/20 px-3 py-3 text-right text-xs font-black text-foreground active:scale-[0.98]">{p.label}</button>
                    ))}
                  </div>
                </div>
              )}
              {has('sort') && (
                <Group title={t('filter.group.sort')}>
                  <div className="flex flex-wrap gap-2">{sorts.map(s => <button key={s.value} onClick={() => set({ sort: s.value })} className={pill(value.sort === s.value)}>{labelOf(s)}</button>)}</div>
                </Group>
              )}
              {has('type') && options.type?.length > 0 && (
                <Group title={t('filter.group.type')}>
                  <div className="flex flex-wrap gap-2">{options.type.map(ty => <button key={ty.value} onClick={() => toggleType(ty.value)} className={pill(value.types.includes(ty.value))}>{labelOf(ty)}</button>)}</div>
                </Group>
              )}
              {has('status') && options.status?.length > 0 && (
                <Group title={t('filter.group.status')}>
                  <div className="flex flex-wrap gap-2">{options.status.map(s => <button key={s.value} onClick={() => set({ status: value.status === s.value ? '' : s.value })} className={pill(value.status === s.value)}>{labelOf(s)}</button>)}</div>
                </Group>
              )}
              {has('year') && (
                <Group title={t('filter.group.year')}>
                  <select value={value.year} onChange={e => set({ year: e.target.value })} className="bg-muted/30 border border-border/40 text-foreground text-sm rounded-xl px-4 py-2.5 outline-none w-44">
                    <option value="">{t('filter.allYears')}</option>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </Group>
              )}
              {has('season') && (
                <Group title={t('filter.group.season')}>
                  <div className="flex flex-wrap gap-2">{SEASONS.map(s => <button key={s.value} onClick={() => set({ season: value.season === s.value ? '' : s.value })} className={pill(value.season === s.value)}>{labelOf(s)}</button>)}</div>
                </Group>
              )}
              {has('rating') && (
                <Group title={t('filter.group.age')}>
                  <div className="flex flex-wrap gap-2">{RATINGS.map(r => <button key={r.value} onClick={() => set({ rating: value.rating === r.value ? '' : r.value })} className={pill(value.rating === r.value)}>{labelOf(r)}</button>)}</div>
                </Group>
              )}
              {has('score') && (
                <Group title={t('filter.group.minScore')}>
                  <div className="flex flex-wrap gap-2">{SCORES.map(r => <button key={r.value} onClick={() => set({ minScore: value.minScore === r.value ? '' : r.value })} className={pill(value.minScore === r.value)}>★ {r.label}</button>)}</div>
                </Group>
              )}
              {has('genres') && (
                <Group title={t('filter.group.genres', { n: availableGenres && !allowAdult ? availableGenres.size : GENRES.filter((g) => allowAdult || !WHITELIST_ONLY_GENRES.includes(g.id)).length })}>
                  <div className="flex items-center gap-2 h-10 px-3 rounded-xl bg-muted/20 border border-border/30 mb-3">
                    <Search size={14} className="text-muted-foreground" />
                    <input value={gq} onChange={e => setGq(e.target.value)} placeholder={t('filter.genreSearch')} className="flex-1 bg-transparent outline-none text-sm text-foreground" />
                  </div>
                  <div className="flex gap-2 mb-3 overflow-x-auto scrollbar-hide">
                    {[{ key: 'all', label: t('filter.genreAll') }, ...GENRE_GROUPS.filter(g => !availableGenres || GENRES.some(x => x.group === g.key && (availableGenres.has(x.id) || (allowAdult && WHITELIST_ONLY_GENRES.includes(x.id)))))].map(g => <button key={g.key} onClick={() => setGGroup(g.key)} className={`${pill(gGroup === g.key)} flex-shrink-0`}>{g.key === 'all' ? g.label : genreGroupLabel(g.key, lang)}</button>)}
                  </div>
                  {allowExclude && <p className="text-[10px] text-muted-foreground mb-2">{t('filter.excludeHint')}</p>}
                  <div className="flex flex-wrap gap-2">
                    {genreList.map(g => {
                      const on = value.genres.includes(g.id), off = value.exclude.includes(g.id);
                      return allowExclude ? (
                        <div key={g.id} className={`flex items-center rounded-full border overflow-hidden ${on ? 'border-neon/40' : off ? 'border-destructive/40' : 'border-border/30'}`}>
                          <button onClick={() => tapGenre(g.id)} data-genre={g.id} className={`px-2.5 py-1.5 text-xs font-medium ${on ? 'bg-neon/20 text-neon' : 'bg-muted/10 text-muted-foreground'}`}>{genreLabel(g, lang)}</button>
                          <button onClick={() => banGenre(g.id)} aria-label={t('filter.hide')} className={`px-2 py-1.5 text-xs border-r border-border/30 ${off ? 'bg-destructive/20 text-destructive' : 'bg-muted/10 text-muted-foreground'}`}>✕</button>
                        </div>
                      ) : (
                        <button key={g.id} data-genre={g.id} onClick={() => tapGenre(g.id)} className={pill(on)}>{genreLabel(g, lang)}</button>
                      );
                    })}
                    {!genreList.length && <p className="text-xs text-muted-foreground">{t('filter.noResults')}</p>}
                  </div>
                </Group>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>, document.body);
}
