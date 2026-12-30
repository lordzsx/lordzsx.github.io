import { useMemo, useState } from 'react';
import { Check, ChevronDown, Minus, Search, X } from 'lucide-react';
import { GENRES, GENRE_GROUPS, genreFits, genreLabel, isExtraTag, searchGenres } from '@/lib/genres';
import { TAG_SECTIONS } from '@/lib/genreTags';
import { genreLock } from '@/lib/catalogPlan';
import { useLang } from '@/lib/i18n';
import { GENRE_EMOJI, TAG_SECTION_EMOJI } from './pictures';

function GenreChips({ list, draft, locked, onPick }) {
  const { t, lang } = useLang();
  return (
    <div className="flex flex-wrap gap-2">
      {list.map((g) => {
        const on = draft.genres.includes(g.id); const off = draft.exclude.includes(g.id);
        const name = genreLabel(g, lang);
        return (
          <button key={g.id} type="button" data-genre={g.id} disabled={locked(g)} onClick={() => onPick(g.id)}
            aria-label={on ? t('filter.genreOn', { genre: name }) : off ? t('filter.withoutGenre', { genre: name }) : name} aria-pressed={on || off}
            className={`flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-bold transition active:scale-[.97] disabled:opacity-35 ${
              on ? 'border-primary bg-primary text-primary-foreground' : off ? 'border-destructive/50 bg-destructive/15 text-destructive'
                : 'border-border/50 bg-muted/20 text-foreground/80 hover:border-border'}`}>
            {on ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : off ? <Minus size={14} strokeWidth={3} aria-hidden="true" />
              : GENRE_EMOJI[g.id] && <span aria-hidden="true">{GENRE_EMOJI[g.id]}</span>}
            <span className={off ? 'line-through' : ''}>{name}</span>
            {g.group === 'demo' && <span className="text-[11.5px] font-medium opacity-70">{t(`filter.demo.${g.id}`)}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** "I want" and "I don't want" decide what a tap means; a second tap takes it back. */
export default function GenrePicker({ draft, set, availableGenres, catalog, kind }) {
  const { t } = useLang();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('genre');
  const [section, setSection] = useState('');
  const [without, setWithout] = useState(false);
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


  const pick = (id) => {
    const rest = { genres: draft.genres.filter((x) => x !== id), exclude: draft.exclude.filter((x) => x !== id) };
    const key = without ? 'exclude' : 'genres';
    set(draft[key].includes(id) ? rest : { ...rest, [key]: [...rest[key], id] });
  };
  const MODES = [
    { off: false, label: t('filter.want'), Icon: Check, tone: 'bg-primary text-primary-foreground' },
    { off: true, label: t('filter.dontWant'), Icon: X, tone: 'bg-destructive text-destructive-foreground' },
  ];

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-2xl bg-muted/25 p-1" role="group" aria-label={t('filter.group.genres')}>
        {MODES.map(({ off, label, Icon, tone }) => (
          <button key={label} type="button" aria-pressed={without === off} onClick={() => setWithout(off)} data-mode={off ? 'without' : 'want'}
            className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-black transition-colors ${without === off ? tone : 'text-muted-foreground'}`}>
            <Icon size={16} strokeWidth={3} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      <div className="mb-3 flex h-11 items-center gap-2 rounded-xl border border-border/50 bg-muted/20 px-3 focus-within:border-primary">
        <Search size={15} className="text-muted-foreground" aria-hidden="true" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('filter.genreSearch')} aria-label={t('filter.genreSearch')}
          enterKeyHint="done" dir="auto"
          onKeyDown={(e) => { if (e.key === 'Enter' && query.trim() && list[0] && !locked(list[0])) { e.preventDefault(); if (!chosen(list[0])) pick(list[0].id); setQuery(''); } }}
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
                  <span className="text-lg" aria-hidden="true">{TAG_SECTION_EMOJI[key]}</span>
                  <span className="flex-1">{t(`genreSection.${key}`)}</span>
                  {n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground">{n}</span>}
                  <span className="text-[11.5px] tabular-nums text-muted-foreground">{inside.length}</span>
                  <ChevronDown size={15} aria-hidden="true" className={`text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
                {expanded && <div className="px-3 pb-3.5 pt-0.5"><GenreChips list={inside} draft={draft} locked={locked} onPick={pick} /></div>}
              </div>
            );
          })}
        </div>
      ) : list.length ? <GenreChips list={list} draft={draft} locked={locked} onPick={pick} />
        : <p className="text-xs text-muted-foreground">{t('filter.noResults')}</p>}
      {lock.reason && list.some(locked) && <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground"><bdi>{t(`filter.lock.${lock.reason}`)}</bdi></p>}
    </div>
  );
}
