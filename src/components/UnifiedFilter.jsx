import { sheetTransition } from '@/lib/motion';
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { RotateCcw, SlidersHorizontal, Star, X } from 'lucide-react';
import { genreById, genreLabel, isExtraTag } from '@/lib/genres';
import { EMPTY_FILTER, FRESH_KEYS, activeCount, normalizeFilter } from '@/lib/filterSpec';
import { CATALOG_SORTS, RATINGS, SCORES, SEASONS, lengthOptions, nearSeasons, statusOptions, typeOptions } from '@/lib/filterOptions';
import { useLang } from '@/lib/i18n';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import GenrePicker from './filter/GenrePicker';
import { Chips, Choice, ChoiceList, Group, Pill, YearSelect } from './filter/parts';
import { LENGTH_EMOJI, RATING_EMOJI, SEASON_EMOJI, SORT_EMOJI, STATUS_EMOJI, TYPE_EMOJI } from './filter/pictures';
import { useBackClose } from '@/hooks/useBackClose';

/**
 * The one filter of the app. Every page opens this same sheet and only chooses
 * which facets it offers. Choices stay a draft until "show" is pressed; closing
 * the sheet any other way leaves the page as it was.
 *
 * The value it reads and returns is described in lib/filterSpec.js.
 */
export { EMPTY_FILTER, activeCount };

/** The tiles of the window, and the facets each one holds. */
const SECTIONS = [
  { key: 'ideas', emoji: '✨', facets: [] },
  { key: 'story', emoji: '🎭', facets: ['genres'] },
  { key: 'form', emoji: '📺', facets: ['type', 'length'] },
  { key: 'time', emoji: '📅', facets: ['fresh', 'season', 'year'] },
  { key: 'state', emoji: '🚦', facets: ['status'] },
  { key: 'score', emoji: '⭐', facets: ['score', 'rating'] },
  { key: 'order', emoji: '🔢', facets: ['sort'] },
  { key: 'mine', emoji: '🏠', facets: ['mine'] },
];
const SECTION_OF = { ...Object.fromEntries(SECTIONS.flatMap(({ key, facets }) => facets.map((f) => [f, key]))), g: 'story', x: 'story' };
const SORT_HINTS = new Set(['mine', 'popularity', 'trending', 'rating', 'score', 'favorites', 'relevance', 'added_desc', 'added_asc', 'newest', 'oldest', 'az', 'za', 'title', 'type']);

const YEAR_NOW = new Date().getFullYear();
const YEARS = Array.from({ length: YEAR_NOW + 1 - 1959 }, (_, i) => String(YEAR_NOW + 1 - i));
const DECADES = [2020, 2010, 2000, 1990, 1980];

// Cards name the formats in English; here the name follows the app's language.
const TYPE_NAMES = new Set(Object.keys(TYPE_EMOJI));
const typeName = (x, t) => (TYPE_NAMES.has(x.value) ? t(`filter.typeName.${x.value}`) : x.label);

const useLabel = () => {
  const { t } = useLang();
  return (option) => (option?.labelKey ? t(option.labelKey) : option?.label);
};

/** Every active choice as { key, label, tone, off } where off() is the value without it. */
function describe(value, { options, defaultSort, kind, t, lang, labelOf }) {
  const v = normalizeFilter(value, defaultSort);
  const find = (list, key) => labelOf((list || []).find((o) => o.value === key)) || key;
  const out = [];
  const add = (key, label, patch, tone = '') => out.push({ key, label, tone, section: SECTION_OF[key.split('-')[0]], off: () => ({ ...v, ...patch }) });
  if (v.sort && v.sort !== defaultSort) add('sort', t('filter.sortLabel', { label: find(options.sort || CATALOG_SORTS, v.sort) }), { sort: defaultSort });
  v.types.forEach((x) => add(`type-${x}`, typeName({ value: x, label: find(options.type || typeOptions(kind), x) }, t), { types: v.types.filter((y) => y !== x) }));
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
  const content = useRef(null);
  const [tile, setTile] = useState('');
  const [draft, setDraft] = useState(() => normalizeFilter(value, defaultSort));
  useBodyScrollLock(open);
  useBackClose(open, onClose);

  useEffect(() => {
    if (!open) return undefined;
    setDraft(normalizeFilter(value, defaultSort));
    setTile('');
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
  const tiles = SECTIONS.map((x) => (x.key === 'form' && kind === 'manga' ? { ...x, emoji: '📚' } : x)).filter(({ key, facets: own }) => {
    if (key === 'ideas') return presets?.length > 0;
    return own.some((f) => has(f) && (f !== 'type' || typeList.length > 1) && (!['season', 'rating'].includes(f) || kind === 'anime'));
  });
  const current = tiles.some((x) => x.key === tile) ? tile : (tiles.find((x) => chosen.some((c) => c.section === x.key)) || tiles[0])?.key;
  const panels = {
    ideas: () => (
      <ChoiceList>
        {presets.map((p) => {
          const next = normalizeFilter({ ...EMPTY_FILTER, sort: defaultSort, ...p.apply }, defaultSort);
          const on = JSON.stringify(next) === JSON.stringify(draft);
          return <Choice key={p.label} on={on} emoji={p.emoji} label={p.label} onClick={() => setDraft(on ? normalizeFilter({ ...EMPTY_FILTER, sort: defaultSort }) : next)} />;
        })}
      </ChoiceList>
    ),
    story: () => <GenrePicker draft={draft} set={set} availableGenres={availableGenres} catalog={catalog} kind={genreKind} />,
    form: () => (
      <>
        {has('type') && typeList.length > 1 && (
          <Group title={t('filter.group.type')}>
            <ChoiceList>
              {typeList.map((x) => (
                <Choice key={x.value} on={draft.types.includes(x.value)} emoji={TYPE_EMOJI[x.value]} label={typeName(x, t)} hint={typeName(x, t) === x.label ? t(`filter.typeHint.${x.value}`) : `${x.label} · ${t(`filter.typeHint.${x.value}`)}`}
                  onClick={() => set({ types: draft.types.includes(x.value) ? draft.types.filter((y) => y !== x.value) : [...draft.types, x.value] })} />
              ))}
            </ChoiceList>
          </Group>
        )}
        {has('length') && (
          <Group title={t(`filter.group.length.${kind}`)} hint={draft.length ? t('filter.lengthHint') : ''}>
            <ChoiceList>
              {lengthOptions(kind).map((l) => <Choice key={l.value} on={draft.length === l.value} emoji={LENGTH_EMOJI[l.value]} label={t(`filter.lengthName.${l.value}`)} hint={labelOf(l)} onClick={() => flip('length', l.value)} />)}
            </ChoiceList>
          </Group>
        )}
      </>
    ),
    time: () => (
      <>
        {has('fresh') && (
          <Group title={t('latest.freshness')}>
            <div className="grid grid-cols-2 gap-2">{FRESH_KEYS.map((x) => <Pill key={x} on={draft.fresh === x} onClick={() => flip('fresh', x)}>{t(`latest.fresh.${x}`)}</Pill>)}</div>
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
                      className={`flex min-h-16 flex-col items-center justify-center rounded-xl border px-1 transition active:scale-[.97] ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border/50 bg-muted/20 text-foreground/80 hover:border-border'}`}>
                      <span className="text-[12.5px] font-black">{t(`filter.season.${s.key}`)}</span>
                      <span className={`text-[12px] font-bold ${on ? '' : 'text-muted-foreground'}`}>{t(`filter.season.${s.season}`)} {s.year}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="grid grid-cols-4 gap-2">
              {SEASONS.map((s) => (
                <button key={s.value} type="button" aria-pressed={draft.season === s.value} onClick={() => flip('season', s.value)}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border text-[12.5px] font-bold transition active:scale-[.97] ${draft.season === s.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border/50 bg-muted/20 text-foreground/80 hover:border-border'}`}>
                  <span className="text-lg leading-none" aria-hidden="true">{SEASON_EMOJI[s.value]}</span>{labelOf(s)}
                </button>
              ))}
            </div>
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
      </>
    ),
    state: () => (
      <ChoiceList>
        {(options.status || statusOptions(kind)).map((s) => (
          <Choice key={s.value} on={draft.status === s.value} emoji={STATUS_EMOJI[s.value]} label={labelOf(s)} hint={t(`filter.statusHint.${s.value}`)}
            disabled={catalog && kind === 'anime' && !!draft.rating && ['hiatus', 'cancelled'].includes(s.value)} onClick={() => flip('status', s.value)} />
        ))}
      </ChoiceList>
    ),
    score: () => (
      <>
        {has('score') && (
          <Group title={t('filter.group.minScore')} hint={t('filter.scoreHint')}>
            <div className="grid grid-cols-5 gap-2">
              {SCORES.map((s) => <Pill key={s.value} on={draft.minScore === s.value} onClick={() => flip('minScore', s.value)}><span className="flex items-center justify-center gap-1 tabular-nums"><Star size={12} fill="currentColor" aria-hidden="true" /><span dir="ltr">{s.label}</span></span></Pill>)}
            </div>
          </Group>
        )}
        {has('rating') && kind === 'anime' && (
          <Group title={t('filter.group.age')} hint={ratingLocked ? t('filter.lock.age') : ''}>
            <ChoiceList>
              {RATINGS.map((r) => <Choice key={r.value} on={draft.rating === r.value} disabled={ratingLocked} emoji={RATING_EMOJI[r.value]} label={labelOf(r)} hint={t(`filter.ratingHint.${r.value}`)} onClick={() => flip('rating', r.value)} />)}
            </ChoiceList>
          </Group>
        )}
      </>
    ),
    order: () => (
      <ChoiceList>
        {(options.sort || CATALOG_SORTS).map((s) => (
          <Choice key={s.value} on={draft.sort === s.value} disabled={s.value === 'trending' && !!draft.rating} emoji={SORT_EMOJI[s.value]} label={labelOf(s)}
            hint={SORT_HINTS.has(s.value) ? t(`filter.sortHint.${s.value}`) : ''} onClick={() => set({ sort: s.value })} />
        ))}
      </ChoiceList>
    ),
    mine: () => (
      <ChoiceList>
        <Choice on={!draft.hideMine} emoji="🌈" label={t('filter.mineAll')} hint={t('filter.mineAllHint')} onClick={() => set({ hideMine: false })} />
        <Choice on={draft.hideMine} emoji="🙈" label={t('filter.hideMine')} hint={t('filter.hideMineHint')} onClick={() => set({ hideMine: true })} />
      </ChoiceList>
    ),
  };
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

            <div className="flex min-h-0 flex-1 flex-col md:flex-row">
              <nav className={`grid flex-shrink-0 gap-1.5 border-b border-border/30 px-4 py-3 md:flex md:w-52 md:flex-col md:border-b-0 md:border-e md:px-3 ${tiles.length > 6 ? 'grid-cols-4' : tiles.length > 4 ? 'grid-cols-3' : 'grid-cols-4'}`}
                role="tablist" aria-label={t('filter.sections')}>
                {tiles.map(({ key, emoji }) => {
                  const on = key === current;
                  const n = chosen.filter((c) => c.section === key).length;
                  return (
                    <button key={key} type="button" role="tab" aria-selected={on} data-tile={key} onClick={() => { setTile(key); content.current?.scrollTo({ top: 0 }); }}
                      className={`relative flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border px-1 transition active:scale-[.97] md:min-h-12 md:flex-row md:justify-start md:gap-3 md:px-3.5 ${
                        on ? 'border-primary bg-primary/15 text-foreground' : 'border-border/40 bg-muted/15 text-foreground/75 hover:border-border'}`}>
                      <span className="text-xl leading-none" aria-hidden="true">{emoji}</span>
                      <span className="max-w-full truncate text-[12px] font-black md:text-[13.5px]">{t(`filter.section.${key}`)}</span>
                      {n > 0 && <span className="absolute end-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground md:static md:ms-auto">{n}</span>}
                    </button>
                  );
                })}
              </nav>

              <div ref={content} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4" role="tabpanel" data-panel={current}>
                <h3 className="text-[17px] font-black text-foreground"><bdi>{t(`filter.ask.${current}`)}</bdi></h3>
                <p className="mb-4 mt-1 text-[12.5px] leading-relaxed text-muted-foreground"><bdi>{t(`filter.help.${current}`)}</bdi></p>
                <div className="space-y-6">{panels[current]?.()}</div>
              </div>
            </div>

            <footer className="flex flex-shrink-0 flex-wrap items-center gap-3 border-t border-border/30 px-5 pt-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + .75rem)' }}>
              <Chips list={chosen} onPick={setDraft} />
              {note && <p className="w-full text-[11.5px] text-muted-foreground" role="status"><bdi>{note}</bdi></p>}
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
