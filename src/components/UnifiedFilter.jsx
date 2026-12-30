import { sheetTransition } from '@/lib/motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { SlidersHorizontal, Search, X, Check, Minus, Star, RotateCcw, ChevronDown } from 'lucide-react';
import { GENRES, GENRE_GROUPS, genreById, genreFits, genreLabel, isExtraTag, searchGenres } from '@/lib/genres';
import { TAG_SECTIONS } from '@/lib/genreTags';
import { EMPTY_FILTER, FRESH_KEYS, activeCount, normalizeFilter } from '@/lib/filterSpec';
import { CATALOG_SORTS, RATINGS, SCORES, SEASONS, lengthOptions, nearSeasons, statusOptions, typeOptions } from '@/lib/filterOptions';
import { genreLock } from '@/lib/catalogPlan';
import { useLang } from '@/lib/i18n';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';

/**
 * The one filter of the app. Every page opens this same sheet and only chooses
 * which facets it offers. Choices stay a draft until "show" is pressed; closing
 * the sheet any other way leaves the page as it was.
 *
 * The value it reads and returns is described in lib/filterSpec.js.
 */
export { EMPTY_FILTER, activeCount };

const YEAR_NOW = new Date().getFullYear();
const YEARS = Array.from({ length: YEAR_NOW + 1 - 1959 }, (_, i) => String(YEAR_NOW + 1 - i));
const DECADES = [2020, 2010, 2000, 1990, 1980];

const useLabel = () => {
  const { t } = useLang();
  return (option) => (option?.labelKey ? t(option.labelKey) : option?.label);
};

/** Every active choice as { key, label, tone, off } where off() is the value without it. */
function describe(value, { options, defaultSort, kind, t, lang, labelOf }) {
  const v = normalizeFilter(value, defaultSort);
  const find = (list, key) => labelOf((list || []).find((o) => o.value === key)) || key;
  const out = [];
  const add = (key, label, patch, tone = '') => out.push({ key, label, tone, off: () => ({ ...v, ...patch }) });
  if (v.sort && v.sort !== defaultSort) add('sort', t('filter.sortLabel', { label: find(options.sort || CATALOG_SORTS, v.sort) }), { sort: defaultSort });
  v.types.forEach((x) => add(`type-${x}`, find(options.type || typeOptions(kind), x), { types: v.types.filter((y) => y !== x) }));
  if (v.status) add('status', find(options.status || statusOptions(kind), v.status), { status: '' });
  if (v.year) add('year', v.yearTo ? t('filter.yearRange', { from: v.year, to: v.yearTo }) : v.year, { year: '', yearTo: '' });
  if (v.season) add('season', find(SEASONS, v.season), { season: '' });
  if (v.fresh) add('fresh', t(`latest.fresh.${v.fresh}`), { fresh: '' });
  if (v.length) add('length', find(lengthOptions(kind), v.length), { length: '' });
  if (v.rating) add('rating', t('filter.ratingLabel', { label: find(RATINGS, v.rating) }), { rating: '' });
  if (v.minScore) add('score', t('filter.scoreLabel', { n: v.minScore }), { minScore: '' });
  v.genres.forEach((id) => add(`g-${id}`, genreLabel(genreById(id), lang), { genres: v.genres.filter((x) => x !== id) }));
  v.exclude.forEach((id) => add(`x-${id}`, t('filter.withoutGenre', { genre: genreLabel(genreById(id), lang) }), { exclude: v.exclude.filter((x) => x !== id) }, 'off'));
  if (v.hideMine) add('mine', t('filter.hideMine'), { hideMine: false });
  return out;
}

export function FilterTrigger({ value, onOpen, defaultSort = '', className = '' }) {
  const { t } = useLang();
  const n = activeCount(value, defaultSort);
  return (
    <button type="button" onClick={onOpen} aria-label={n ? t('filter.ariaCount', { n }) : t('filter.aria')} data-testid="filter-trigger"
      className={`flex h-11 flex-shrink-0 items-center justify-center gap-2 rounded-xl border px-3.5 text-[12.5px] font-bold transition active:scale-[.97] ${
        n ? 'border-primary/45 bg-primary/10 text-primary' : 'border-border/50 bg-muted/20 text-foreground/80'} ${className}`}>
      <SlidersHorizontal size={15} aria-hidden="true" />
      <span>{t('filter.trigger')}</span>
      {n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-black tabular-nums text-primary-foreground">{n}</span>}
    </button>
  );
}

function Chips({ list, onPick, onClear, className = '' }) {
  const { t } = useLang();
  if (!list.length) return null;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} data-testid="filter-chips">
      {list.map(({ key, label, tone, off }) => (
        <button key={key} type="button" onClick={() => onPick(off())} aria-label={t('filter.removeOne', { label })}
          className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-bold transition active:scale-[.97] ${
            tone === 'off' ? 'border-destructive/35 bg-destructive/10 text-destructive' : 'border-primary/30 bg-primary/10 text-primary'}`}>
          <span dir="auto">{label}</span><X size={12} aria-hidden="true" />
        </button>
      ))}
      {onClear && <button type="button" onClick={onClear} className="h-8 px-2 text-[11.5px] font-bold text-muted-foreground hover:text-foreground">{t('filter.clearAll')}</button>}
    </div>
  );
}

function Group({ title, hint = '', children }) {
  return (
    <section role="group" aria-label={title}>
      <h3 className="mb-2.5 text-[13px] font-black text-foreground">{title}</h3>
      {children}
      {hint && <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">{hint}</p>}
    </section>
  );
}

function Pill({ on, disabled = false, onClick, children, ...rest }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} {...rest}
      className={`min-h-10 rounded-xl border px-3.5 text-[12.5px] font-bold transition active:scale-[.97] disabled:opacity-35 ${
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border/50 bg-muted/20 text-foreground/75 hover:border-border'}`}>
      {children}
    </button>
  );
}

function YearSelect({ label, value, empty, onChange, years, disabled = false }) {
  return (
    <label className="min-w-0 flex-1">
      <span className="mb-1 block text-[11.5px] font-bold text-muted-foreground">{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-border/50 bg-muted/30 px-3 text-sm font-bold tabular-nums text-foreground outline-none focus-visible:border-primary disabled:opacity-40">
        <option value="">{empty}</option>
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    </label>
  );
}

function GenreChips({ list, draft, locked, onPick, lang, t }) {
  return (
    <div className="flex flex-wrap gap-2">
      {list.map((g) => {
          const on = draft.genres.includes(g.id); const off = draft.exclude.includes(g.id);
          const name = genreLabel(g, lang);
          return (
            <button key={g.id} type="button" data-genre={g.id} disabled={locked(g)} onClick={() => onPick(g.id)}
              aria-label={on ? t('filter.genreOn', { genre: name }) : off ? t('filter.withoutGenre', { genre: name }) : name} aria-pressed={on || off}
              className={`flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-bold transition active:scale-[.97] disabled:opacity-35 ${
                on ? 'border-primary bg-primary text-primary-foreground' : off ? 'border-destructive/50 bg-destructive/15 text-destructive'
                  : 'border-border/50 bg-muted/20 text-foreground/75 hover:border-border'}`}>
              {on && <Check size={13} strokeWidth={3} aria-hidden="true" />}{off && <Minus size={13} strokeWidth={3} aria-hidden="true" />}
              <span className={off ? 'line-through' : ''}>{name}</span>
            </button>
          );
      })}
    </div>
  );
}

/** Tap once to require a genre, twice to leave it out, three times to forget it. */
function GenrePicker({ draft, set, availableGenres, catalog, kind }) {
  const { t, lang } = useLang();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('genre');
  const [section, setSection] = useState('world');
  const offered = useMemo(() => GENRES.filter((g) => (availableGenres ? availableGenres.has(g.id) : genreFits(g, kind))
    || draft.genres.includes(g.id) || draft.exclude.includes(g.id)), [availableGenres, kind, draft.genres, draft.exclude]);
  // What only manga (or only anime) has gets a tab of its own.
  const inGroup = (g, key) => (key === 'own' ? Boolean(kind) && g.only === kind : g.group === key && !(kind && g.only === kind));
  const groups = [...GENRE_GROUPS, { key: 'own' }].filter((g) => offered.some((x) => inGroup(x, g.key)));
  const current = groups.some((g) => g.key === group) ? group : groups[0]?.key;
  const list = query.trim() ? searchGenres(query, offered) : offered.filter((g) => inGroup(g, current));
  const sections = current === 'tag' ? Object.keys(TAG_SECTIONS).map((key) => ({ key, list: list.filter((g) => g.section === key) })).filter((x) => x.list.length) : [];
  const lock = catalog ? genreLock(draft) : { extra: false, mal: false, reason: '' };
  const chosen = (g) => draft.genres.includes(g.id) || draft.exclude.includes(g.id);
  const locked = (g) => !chosen(g) && ((lock.extra && isExtraTag(g.id)) || (lock.mal && !g.al));

  const cycle = (id) => {
    if (draft.genres.includes(id)) set({ genres: draft.genres.filter((x) => x !== id), exclude: [...draft.exclude, id] });
    else if (draft.exclude.includes(id)) set({ exclude: draft.exclude.filter((x) => x !== id) });
    else set({ genres: [...draft.genres, id] });
  };

  return (
    <Group title={t('filter.group.genres')}>
      <p className="-mt-1 mb-3 text-[11.5px] leading-relaxed text-muted-foreground">{t('filter.genreHint')}</p>
      <div className="mb-3 flex h-11 items-center gap-2 rounded-xl border border-border/50 bg-muted/20 px-3 focus-within:border-primary">
        <Search size={15} className="text-muted-foreground" aria-hidden="true" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('filter.genreSearch')} aria-label={t('filter.genreSearch')}
          enterKeyHint="done" dir="auto"
          onKeyDown={(e) => { if (e.key === 'Enter' && query.trim() && list[0] && !locked(list[0])) { e.preventDefault(); if (!chosen(list[0])) cycle(list[0].id); setQuery(''); } }}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
        {query && <button type="button" onClick={() => setQuery('')} aria-label={t('filter.remove')} className="p-1 text-muted-foreground"><X size={14} /></button>}
      </div>
      {!query.trim() && groups.length > 1 && (
        <div className="mb-3 flex gap-1 overflow-x-auto rounded-xl bg-muted/25 p-1 scrollbar-hide" role="tablist">
          {groups.map((g) => {
            const n = offered.filter((x) => inGroup(x, g.key) && chosen(x)).length;
            return (
              <button key={g.key} type="button" role="tab" aria-selected={current === g.key} onClick={() => setGroup(g.key)}
                className={`flex h-9 flex-auto items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 text-[12px] font-bold transition-colors ${
                  current === g.key ? 'bg-background text-foreground' : 'text-muted-foreground'}`}>
                {t(g.key === 'own' ? `genreGroup.own.${kind}` : `genreGroup.${g.key}`)}{n > 0 && <span className="text-[11px] font-black text-primary">{n}</span>}
              </button>
            );
          })}
        </div>
      )}
      {!query.trim() && current === 'tag' ? (
        <div className="divide-y divide-border/30 overflow-hidden rounded-2xl border border-border/40">
          {sections.map(({ key, list: inside }) => {
            const n = inside.filter(chosen).length;
            const expanded = section === key;
            return (
              <div key={key}>
                <button type="button" aria-expanded={expanded} data-section={key} onClick={() => setSection(expanded ? '' : key)}
                  className="flex min-h-12 w-full items-center gap-2 px-3.5 text-start text-[13px] font-bold text-foreground/85 hover:bg-muted/20">
                  <span className="flex-1">{t(`genreSection.${key}`)}</span>
                  {n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground">{n}</span>}
                  <span className="text-[11.5px] tabular-nums text-muted-foreground">{inside.length}</span>
                  <ChevronDown size={15} aria-hidden="true" className={`text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
                {expanded && <div className="px-3 pb-3.5 pt-0.5"><GenreChips list={inside} draft={draft} locked={locked} onPick={cycle} lang={lang} t={t} /></div>}
              </div>
            );
          })}
        </div>
      ) : list.length ? <GenreChips list={list} draft={draft} locked={locked} onPick={cycle} lang={lang} t={t} />
        : <p className="text-xs text-muted-foreground">{t('filter.noResults')}</p>}
      {lock.reason && list.some(locked) && <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">{t(`filter.lock.${lock.reason}`)}</p>}
    </Group>
  );
}

/**
 * facets: any of sort, fresh, type, status, year, season, length, rating, score, genres, mine.
 * countFor(value) gives the exact number of works for lists held on the device;
 * catalogue pages leave it out and set `catalog`.
 */
export default function UnifiedFilter({
  open, onClose, value, onChange, defaultSort = '', kind = 'anime',
  facets = ['sort', 'type', 'status', 'year', 'season', 'length', 'rating', 'score', 'genres'],
  options = {}, presets = null, genreKind = kind, countFor = null, availableGenres = null, catalog = false, note = '',
}) {
  const { t, lang, dir } = useLang();
  const labelOf = useLabel();
  const panel = useRef(null);
  const [draft, setDraft] = useState(() => normalizeFilter(value, defaultSort));
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    setDraft(normalizeFilter(value, defaultSort));
    const back = document.activeElement;
    const focus = setTimeout(() => panel.current?.focus({ preventScroll: true }), 40);
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(focus); window.removeEventListener('keydown', onKey); back?.focus?.({ preventScroll: true }); };
    // The draft starts from the page's value each time the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const has = (facet) => facets.includes(facet);
  const set = (patch) => setDraft((d) => normalizeFilter({ ...d, ...patch }, defaultSort));
  const flip = (key, x) => set({ [key]: draft[key] === x ? '' : x });
  const chosen = describe(draft, { options, defaultSort, kind, t, lang, labelOf });
  const count = open && countFor ? countFor(draft) : null;
  const typeList = options.type || typeOptions(kind);
  // The age rating and the detailed tags come from different catalogues.
  const picked = [...draft.genres, ...draft.exclude];
  const ratingLocked = catalog && !draft.rating && (picked.some(isExtraTag) || draft.sort === 'trending' || (kind === 'anime' && ['hiatus', 'cancelled'].includes(draft.status)));
  const apply = () => { onChange(draft); onClose(); };

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[200] bg-black/65" onClick={onClose} />
          <motion.div ref={panel} tabIndex={-1} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={sheetTransition}
            className="zord-sheet zord-sheet-wide fixed bottom-0 left-0 right-0 z-[210] flex h-[92dvh] flex-col overflow-hidden rounded-t-3xl border-t border-border/40 bg-card outline-none"
            dir={dir} role="dialog" aria-modal="true" aria-label={t('filter.aria')} data-testid="unified-filter">
            <header className="flex flex-shrink-0 items-center gap-3 border-b border-border/30 px-5 py-3">
              <h2 className="flex-1 text-base font-black text-foreground">{t('filter.title')}</h2>
              <button type="button" onClick={onClose} aria-label={t('filter.close')} className="grid h-11 w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted/30">
                <X size={18} />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">
              {chosen.length > 0 && <Chips list={chosen} onPick={setDraft} className="mb-5" />}
              {presets?.length > 0 && !chosen.length && (
                <div className="-mx-5 mb-6 flex gap-2 overflow-x-auto px-5 scrollbar-hide" role="group" aria-label={t('filter.readyPresets')}>
                  {presets.map((p) => (
                    <button key={p.label} type="button" onClick={() => setDraft(normalizeFilter({ ...EMPTY_FILTER, sort: defaultSort, ...p.apply }, defaultSort))}
                      className="h-10 flex-shrink-0 rounded-xl border border-primary/25 bg-primary/[.06] px-3.5 text-[12.5px] font-bold text-primary active:scale-[.97]">{p.label}</button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-7 md:grid-cols-2 md:gap-9">
                <div className="space-y-7">
                  {has('sort') && (
                    <Group title={t('filter.group.sort')}>
                      <div className="flex flex-wrap gap-2">
                        {(options.sort || CATALOG_SORTS).map((s) => <Pill key={s.value} on={draft.sort === s.value} disabled={s.value === 'trending' && !!draft.rating} onClick={() => set({ sort: s.value })}>{labelOf(s)}</Pill>)}
                      </div>
                    </Group>
                  )}
                  {has('fresh') && (
                    <Group title={t('latest.freshness')}>
                      <div className="flex flex-wrap gap-2">{FRESH_KEYS.map((x) => <Pill key={x} on={draft.fresh === x} onClick={() => flip('fresh', x)}>{t(`latest.fresh.${x}`)}</Pill>)}</div>
                    </Group>
                  )}
                  {has('type') && typeList.length > 1 && (
                    <Group title={t('filter.group.type')}>
                      <div className="flex flex-wrap gap-2">
                        {typeList.map((x) => <Pill key={x.value} on={draft.types.includes(x.value)} onClick={() => set({ types: draft.types.includes(x.value) ? draft.types.filter((y) => y !== x.value) : [...draft.types, x.value] })}>{labelOf(x)}</Pill>)}
                      </div>
                    </Group>
                  )}
                  {has('status') && (
                    <Group title={t('filter.group.status')}>
                      <div className="flex flex-wrap gap-2">
                        {(options.status || statusOptions(kind)).map((s) => <Pill key={s.value} on={draft.status === s.value} disabled={catalog && kind === 'anime' && !!draft.rating && ['hiatus', 'cancelled'].includes(s.value)} onClick={() => flip('status', s.value)}>{labelOf(s)}</Pill>)}
                      </div>
                    </Group>
                  )}
                  {has('season') && kind === 'anime' && (
                    <Group title={t('filter.group.season')} hint={draft.season && !draft.year ? t('filter.seasonHint') : ''}>
                      {has('year') && (
                        <div className="mb-2 grid grid-cols-3 gap-2">
                          {nearSeasons().map((s) => {
                            const on = draft.season === s.season && draft.year === s.year && !draft.yearTo;
                            return (
                              <button key={s.key} type="button" aria-pressed={on} data-season={s.key} onClick={() => set(on ? { season: '', year: '' } : { season: s.season, year: s.year, yearTo: '' })}
                                className={`flex min-h-14 flex-col items-center justify-center rounded-xl border px-2 transition active:scale-[.97] ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border/50 bg-muted/20 text-foreground/80 hover:border-border'}`}>
                                <span className={`text-[11px] font-bold ${on ? '' : 'text-muted-foreground'}`}>{t(`filter.season.${s.key}`)}</span>
                                <span className="text-[12.5px] font-black">{t(`filter.season.${s.season}`)} {s.year}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <div className="grid grid-cols-4 gap-2">{SEASONS.map((s) => <Pill key={s.value} on={draft.season === s.value} onClick={() => flip('season', s.value)}>{labelOf(s)}</Pill>)}</div>
                    </Group>
                  )}
                  {has('year') && (
                    <Group title={t('filter.group.year')}>
                      <div className="flex gap-3">
                        <YearSelect label={t('filter.yearFrom')} value={draft.year} empty={t('filter.allYears')} years={YEARS} onChange={(y) => set({ year: y, yearTo: y ? draft.yearTo : '' })} />
                        <YearSelect label={t('filter.yearTo')} value={draft.yearTo} empty={t('filter.sameYear')} disabled={!draft.year}
                          years={YEARS.filter((y) => Number(y) > Number(draft.year))} onChange={(y) => set({ yearTo: y })} />
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {DECADES.map((d) => {
                          const to = String(d + 9 > YEAR_NOW ? YEAR_NOW : d + 9);
                          const on = draft.year === String(d) && draft.yearTo === to;
                          return <Pill key={d} on={on} onClick={() => set(on ? { year: '', yearTo: '' } : { year: String(d), yearTo: to })}>{t('filter.decade', { d })}</Pill>;
                        })}
                      </div>
                    </Group>
                  )}
                  {has('score') && (
                    <Group title={t('filter.group.minScore')}>
                      <div className="grid grid-cols-5 gap-2">
                        {SCORES.map((s) => <Pill key={s.value} on={draft.minScore === s.value} onClick={() => flip('minScore', s.value)}><span className="flex items-center justify-center gap-1 tabular-nums"><Star size={11} fill="currentColor" aria-hidden="true" /><span dir="ltr">{s.label}</span></span></Pill>)}
                      </div>
                    </Group>
                  )}
                  {has('length') && (
                    <Group title={t(`filter.group.length.${kind}`)} hint={draft.length ? t('filter.lengthHint') : ''}>
                      <div className="flex flex-wrap gap-2">{lengthOptions(kind).map((l) => <Pill key={l.value} on={draft.length === l.value} onClick={() => flip('length', l.value)}>{labelOf(l)}</Pill>)}</div>
                    </Group>
                  )}
                  {has('rating') && kind === 'anime' && (
                    <Group title={t('filter.group.age')} hint={ratingLocked ? t('filter.lock.age') : ''}>
                      <div className="flex flex-wrap gap-2">{RATINGS.map((r) => <Pill key={r.value} on={draft.rating === r.value} disabled={ratingLocked} onClick={() => flip('rating', r.value)}>{labelOf(r)}</Pill>)}</div>
                    </Group>
                  )}
                  {has('mine') && (
                    <button type="button" role="switch" aria-checked={draft.hideMine} onClick={() => set({ hideMine: !draft.hideMine })}
                      className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-border/50 bg-muted/20 px-3.5 text-[12.5px] font-bold text-foreground/85">
                      <span className="flex-1 text-start">{t('filter.hideMine')}</span>
                      <span className={`flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${draft.hideMine ? 'justify-end bg-primary' : 'justify-start bg-muted'}`}>
                        <span className={`h-5 w-5 rounded-full ${draft.hideMine ? 'bg-primary-foreground' : 'bg-foreground/60'}`} />
                      </span>
                    </button>
                  )}
                </div>
                {has('genres') && <div><GenrePicker draft={draft} set={set} availableGenres={availableGenres} catalog={catalog} kind={genreKind} /></div>}
              </div>
            </div>

            <footer className="flex flex-shrink-0 flex-wrap items-center gap-3 border-t border-border/30 px-5 pt-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + .75rem)' }}>
              {note && <p className="w-full text-[11.5px] text-muted-foreground" role="status">{note}</p>}
              <button type="button" onClick={() => setDraft(normalizeFilter({ ...EMPTY_FILTER, sort: defaultSort }))} disabled={!chosen.length}
                className="flex h-12 items-center gap-2 rounded-xl border border-border/50 px-4 text-[13px] font-bold text-foreground/80 disabled:opacity-35">
                <RotateCcw size={14} aria-hidden="true" /> {t('filter.reset')}
              </button>
              <button type="button" onClick={apply} data-testid="filter-apply"
                className="h-12 flex-1 rounded-xl bg-primary text-[13.5px] font-black text-primary-foreground transition active:scale-[.98]">
                {count == null ? t('filter.apply') : count ? t('filter.showResults', { n: count }) : t('filter.showNone')}
              </button>
            </footer>
          </motion.div>
        </>
      )}
    </AnimatePresence>, document.body);
}
