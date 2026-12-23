import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Cake, Droplets, Flag, Heart, Loader2, Mic, Ruler, Scale, Search, Shield, UserRound, Users, X } from 'lucide-react';
import { anilistCharacter, anilistCharactersPage } from '@/lib/anilist';
import { jikanGet } from '@/lib/jikan';
import { favoriteCount, mergeCharacterData, parseCharacterStats } from '@/lib/characterProfile';
import { cachedCharacterAr, translateCharacterSession } from '@/lib/synopsisAr';
import { normalizeForSearch } from '@/lib/titleSystem';
import { useLang } from '../../lib/i18n';

const PAGE_SIZE = 25;
const SKELETON_COUNT = 9;

function roleLabel(role, t) {
  return role === 'main' ? t('characterDetail.role.main') : t('characterDetail.role.supporting');
}

function CharacterCard({ character, onOpen }) {
  const { t } = useLang();
  const [broken, setBroken] = useState(false);
  const showImage = character.image && !broken;
  return (
    <motion.button
      type="button"
      onClick={() => onOpen(character)}
      aria-label={character.name}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
      className="group relative aspect-[3/4] w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15171b] text-start shadow-[0_12px_28px_-20px_rgba(0,0,0,.95)]"
    >
      {showImage ? (
        <img
          decoding="async"
          loading="lazy"
          src={character.image}
          alt={character.name}
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-4xl font-black text-white/15">
          {character.name?.charAt(0)}
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black via-black/65 to-transparent" />
      {character.favorites > 0 && (
        <span className="absolute end-1.5 top-1.5 inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/65 px-1.5 py-0.5 text-[8.5px] font-black text-rose-300 backdrop-blur">
          <Heart size={8} fill="currentColor" /> {character.favorites > 999 ? `${Math.round(character.favorites / 100) / 10}k` : character.favorites}
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 p-2">
        <span className="block truncate text-[12px] font-black leading-tight text-white" dir="auto">{character.name}</span>
        {character.native && (
          <span className="mt-0.5 block truncate text-[9px] font-bold text-white/50" dir="auto">{character.native}</span>
        )}
        <span className={`mt-1 inline-flex rounded-full px-1.5 py-0.5 text-[8px] font-black ${
          character.role === 'main'
            ? 'bg-[rgb(var(--neon-rgb)/0.16)] text-[rgb(var(--neon-rgb))]'
            : 'bg-white/[0.08] text-white/55'
        }`}>
          {roleLabel(character.role, t)}
        </span>
      </span>
    </motion.button>
  );
}

function CharacterFacts({ about, role }) {
  const { t } = useLang();
  const stats = parseCharacterStats(about);
  const rows = [
    stats.age && { Icon: UserRound, label: t('characterDetail.age'), value: stats.age },
    stats.height && { Icon: Ruler, label: t('characterDetail.height'), value: stats.height },
    stats.weight && { Icon: Scale, label: t('characterDetail.weight'), value: stats.weight },
    stats.birthday && { Icon: Cake, label: t('characterDetail.birthday'), value: stats.birthday },
    stats.bloodType && { Icon: Droplets, label: t('characterDetail.bloodType'), value: stats.bloodType },
    stats.affiliation && { Icon: Flag, label: t('characterDetail.affiliation'), value: stats.affiliation },
    stats.occupation && { Icon: Shield, label: t('characterDetail.occupation'), value: stats.occupation },
    role && { Icon: Shield, label: t('characterDetail.storyRole'), value: roleLabel(role, t) },
  ].filter(Boolean);
  if (!rows.length) return null;
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
      <p className="mb-2 text-[11px] font-black text-white/80">{t('characterDetail.data')}</p>
      <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {rows.map(({ Icon, label, value }) => (
          <div key={label} className="flex min-w-0 items-start gap-2 rounded-xl bg-white/[0.035] px-2.5 py-2">
            <Icon size={11} className="mt-0.5 shrink-0 text-[rgb(var(--neon-rgb))]" />
            <div className="min-w-0">
              <dt className="text-[9px] font-bold text-white/35">{label}</dt>
              <dd className="break-words text-[11px] font-bold leading-snug text-white/75" dir="auto">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}

function SkeletonCard() {
  return (
    <div className="aspect-[3/4] overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.035]">
      <div className="h-full w-full shimmer" />
    </div>
  );
}

function CharacterModal({ selected, onClose, type }) {
  const { t, dir, lang } = useLang();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [aboutAr, setAboutAr] = useState(null);
  const [translating, setTranslating] = useState(false);

  useEffect(() => {
    if (!selected) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [selected, onClose]);

  useEffect(() => {
    if (!selected) return undefined;
    let alive = true;
    setDetail(null);
    setFailed(false);
    setLoading(true);
    setAboutAr(cachedCharacterAr(selected.alId));
    setTranslating(false);

    // Only the opened character is translated, never the whole list.
    if (lang === 'ar' && selected.malId && !cachedCharacterAr(selected.alId)) {
      setTranslating(true);
      translateCharacterSession({ alId: selected.alId, malId: selected.malId })
        .then((text) => { if (alive && text) setAboutAr(text); })
        .catch(() => {})
        .finally(() => { if (alive) setTranslating(false); });
    }

    const alId = String(selected.alId);
    const malCharacterId = Number(selected.malId) || null;
    const anilistPromise = /^\d+$/.test(alId)
      ? anilistCharacter(alId).catch(() => null)
      : Promise.resolve(null);
    // MAL carries the complete bio, the favourite totals and the structured
    // facts (age/height/weight/affiliation) that AniList does not expose.
    const malPromise = malCharacterId
      ? jikanGet(`/characters/${malCharacterId}/full`).then((json) => {
          const data = json?.data;
          return data && !Array.isArray(data) ? data : null;
        }).catch(() => null)
      : Promise.resolve(null);

    Promise.all([anilistPromise, malPromise])
      .then(([anilistData, malData]) => {
        if (!alive) return;
        const merged = mergeCharacterData(anilistData, malData) || (selected ? {
          ...selected,
          about: selected.about || '',
          favorites: selected.favorites || 0,
        } : null);
        if (merged) setDetail(merged);
        else setFailed(true);
      })
      .finally(() => { if (alive) setLoading(false); });

    return () => { alive = false; };
  }, [selected, lang]);

  if (typeof document === 'undefined') return null;

  const name = detail?.name || selected?.name || '';
  const native = detail?.name_kanji || selected?.native || '';
  const image = detail?.images?.jpg?.image_url || selected?.image || '';
  const role = selected?.role || 'supporting';
  const favorites = favoriteCount(detail?.favorites, selected?.favorites);
  const voice = detail?.voices?.[0]?.person || selected?.voiceActor;
  const about = detail?.about || '';
  const shownAbout = lang === 'ar' ? (aboutAr || about) : about;
  const translationMissing = lang === 'ar' && !aboutAr && !translating && Boolean(about);

  return createPortal(
    <AnimatePresence>
      {selected && (
        <motion.div
          key="character-sheet"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[210] flex items-end justify-center sm:items-center"
          dir={dir}
          role="dialog"
          aria-modal="true"
          aria-label={name}
        >
          <button type="button" aria-label={t('charactersTab.close')} className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />
          <motion.section
            initial={{ y: 44, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 410, damping: 34 }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#0d0e11] shadow-2xl sm:rounded-3xl"
          >
            <div className="relative flex-shrink-0 overflow-hidden px-4 pb-4 pt-5">
              {image && <img loading="lazy" src={image} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-2xl" />}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0d0e11] via-[#0d0e11]/70 to-transparent" />
              <div className="relative flex items-end gap-3">
                <div className="h-[118px] w-[82px] flex-shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-white/[0.06]">
                  {image ? (
                    <img decoding="async" loading="lazy" src={image} alt={name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-2xl font-black text-white/20">{name.charAt(0)}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 pb-1">
                  <p className="text-[9px] font-black uppercase tracking-[0.16em] text-[rgb(var(--neon-rgb))]">
                    {type === 'manga' ? t('characterDetail.manga') : type === 'movie' ? t('movies.badge') : t('characterDetail.anime')}
                  </p>
                  <h2 className="mt-1 break-words text-xl font-black leading-tight text-white" dir="auto">{name}</h2>
                  {native && <p className="mt-0.5 truncate text-[11px] font-bold text-white/45" dir="auto">{native}</p>}
                  <span className="mt-2 inline-flex rounded-full border border-white/10 bg-white/[0.07] px-2 py-0.5 text-[9px] font-black text-white/65">
                    {roleLabel(role, t)}
                  </span>
                </div>
                <button type="button" onClick={onClose} aria-label={t('charactersTab.close')}
                  className="mb-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/35 text-white/65 backdrop-blur active:scale-95">
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-8">
              <div className="flex flex-wrap items-center gap-2">
                {favorites > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 text-[10px] font-black text-rose-300">
                    <Heart size={10} fill="currentColor" /> {favorites.toLocaleString('en-US')} {t('characterDetail.fans')}
                  </span>
                )}
                {voice?.name && (
                  <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-white/[0.055] px-2.5 py-1 text-[10px] font-bold text-white/55">
                    <Mic size={10} className="text-[rgb(var(--neon-rgb))]" />
                    <span className="truncate" dir="auto">{voice.name}</span>
                  </span>
                )}
              </div>

              <CharacterFacts about={shownAbout || about} role={role} />

              <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-black text-white/80">{t('charactersTab.about')}</p>
                  {translating && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-white/40">
                      <Loader2 size={10} className="animate-spin" /> {t('characterDetail.translating')}
                    </span>
                  )}
                </div>
                {loading ? (
                  <div className="space-y-2">
                    <div className="h-3 w-full rounded bg-white/[0.07] shimmer" />
                    <div className="h-3 w-11/12 rounded bg-white/[0.07] shimmer" />
                    <div className="h-3 w-9/12 rounded bg-white/[0.07] shimmer" />
                  </div>
                ) : shownAbout ? (
                  <p className="whitespace-pre-line text-[12px] leading-relaxed text-white/60" dir="auto">{shownAbout}</p>
                ) : failed ? (
                  <p className="text-[11px] font-bold text-white/35">{t('charactersTab.loadFailed')}</p>
                ) : (
                  <p className="text-[11px] font-bold text-white/35">{t('charactersTab.noBio')}</p>
                )}
                {translationMissing && (
                  <p className="mt-2 text-[9px] font-bold text-amber-300/65">{t('charactersTab.translationUnavailable')}</p>
                )}
              </section>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Characters tab: AniList pagination, live search, role filters and a detail sheet. */
export default function CharactersTab({ type = 'anime', kind = type, malId, anilistId = null, characters = [], hideHeader = false }) {
  const { t, dir } = useLang();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [malCharacters, setMalCharacters] = useState([]);
  const sentinelRef = useRef(null);
  const loadingRef = useRef(false);
  const requestRef = useRef(0);

  const sourceCharacters = (characters?.length ? characters : malCharacters) || [];

  // MAL has the real favourite totals and the character ids needed for the
  // full bio sheet. Fetch that list once per work, even when the caller only
  // supplied AniList characters.
  const suppliedCount = characters?.length || 0;
  useEffect(() => {
    if (!malId || suppliedCount) return undefined;
    let on = true;
    jikanGet(`/${type}/${malId}/characters`)
      .then((json) => { if (on) setMalCharacters(Array.isArray(json?.data) ? json.data : []); })
      .catch(() => { if (on) setMalCharacters([]); });
    return () => { on = false; };
  }, [malId, type, suppliedCount]);

  const fallback = useMemo(() => sourceCharacters.map((c, index) => ({
    alId: `fallback-${c.character?.mal_id || index}`,
    malId: Number(c.character?.mal_id) || null,
    name: c.character?.name || '',
    native: c.character?.name_kanji || '',
    about: c.character?.about || '',
    name_kanji: c.character?.name_kanji || '',
    image: c.character?.images?.webp?.image_url || c.character?.images?.jpg?.image_url || '',
    role: c.role === 'Main' ? 'main' : 'supporting',
    favorites: Number(c.favorites) || 0,
    voiceActor: c.voice_actors?.[0]?.person ? {
      name: c.voice_actors[0].person.name || '',
      image: c.voice_actors[0].person.images?.jpg?.image_url || '',
    } : null,
  })).filter((c) => c.name), [sourceCharacters]);


  const loadPage = useCallback(async (targetPage, replace = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const request = ++requestRef.current;
    setLoading(true);
    setError(false);
    try {
      const result = await anilistCharactersPage({
        malId: Number(malId) || null,
        anilistId: Number(anilistId) || null,
        type,
        page: targetPage,
        perPage: PAGE_SIZE,
      });
      if (request !== requestRef.current) return;
      // AniList does not expose a MAL id on Character; match the Jikan fallback
      // by name so on-demand bio translation still has a MAL id to work with.
      const jikanByName = new Map(fallback.map((c) => [normalizeForSearch(c.name), c]));
      const withMal = result.items.map((c) => {
        const matched = jikanByName.get(normalizeForSearch(c.name));
        return {
          ...c,
          malId: c.malId || matched?.malId || null,
          favorites: favoriteCount(c.favorites, matched?.favorites),
        };
      });
      if (!withMal.length && fallback.length) {
        setItems(fallback);
        setTotal(fallback.length);
        setHasNext(false);
        return;
      }
      if (replace) {
        setItems(withMal);
        setPage(1);
      } else {
        setItems((prev) => {
          const seen = new Set(prev.map((c) => String(c.alId)));
          return [...prev, ...withMal.filter((c) => !seen.has(String(c.alId)))];
        });
        setPage(targetPage);
      }
      setTotal(result.total || 0);
      setHasNext(!!result.hasNext);
    } catch {
      if (request !== requestRef.current) return;
      setError(true);
      if (replace) {
        setItems(fallback);
        setTotal(fallback.length);
        setHasNext(false);
      }
    } finally {
      if (request === requestRef.current) setLoading(false);
      loadingRef.current = false;
    }
  }, [malId, anilistId, type, fallback]);

  useEffect(() => {
    setItems([]);
    setPage(1);
    setTotal(0);
    setHasNext(false);
    setSelected(null);
    loadPage(1, true);
  }, [loadPage]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasNext || loading) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadPage(page + 1);
    }, { rootMargin: '320px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNext, loading, page, loadPage]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((character) => {
      if (filter !== 'all' && character.role !== filter) return false;
      if (!q) return true;
      return [character.name, character.native, ...(character.alternative || [])]
        .filter(Boolean)
        .some((name) => String(name).toLowerCase().includes(q));
    });
  }, [items, query, filter]);

  const filters = [
    { id: 'all', label: t('charactersTab.filterAll'), count: items.length },
    { id: 'main', label: t('charactersTab.filterMain'), count: items.filter((c) => c.role === 'main').length },
    { id: 'supporting', label: t('charactersTab.filterSupporting'), count: items.filter((c) => c.role !== 'main').length },
  ];

  return (
    <div dir={dir} className="pb-2">
      {!hideHeader && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5 text-base font-black text-white">
              <Users size={15} className="text-[rgb(var(--neon-rgb))]" /> {t('charactersTab.mainCharacters')}
            </h3>
            <p className="mt-0.5 text-[10px] font-bold text-white/35">
              {total > 0 ? t('charactersTab.total', { n: total }) : t('charactersTab.loading')}
            </p>
          </div>
          {loading && items.length > 0 && <Loader2 size={15} className="animate-spin text-white/30" />}
        </div>
      )}

      <div className="relative mb-2.5">
        <Search size={14} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-white/30" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('charactersTab.searchPlaceholder')}
          aria-label={t('charactersTab.searchPlaceholder')}
          autoComplete="off"
          className="h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.045] ps-9 pe-9 text-[12px] font-bold text-white placeholder:text-white/30 focus:border-[rgb(var(--neon-rgb)/0.5)] focus:outline-none"
          dir="auto"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label={t('charactersTab.clearSearch')}
            className="absolute end-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/45 hover:bg-white/10 hover:text-white">
            <X size={13} />
          </button>
        )}
      </div>

      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
        {filters.map((entry) => {
          const active = filter === entry.id;
          return (
            <button key={entry.id} type="button" onClick={() => setFilter(entry.id)}
              className={`h-8 flex-shrink-0 rounded-full border px-3 text-[10px] font-black transition-colors ${
                active
                  ? 'border-[rgb(var(--neon-rgb)/0.45)] bg-[rgb(var(--neon-rgb)/0.16)] text-[rgb(var(--neon-rgb))]'
                  : 'border-white/[0.08] bg-white/[0.035] text-white/50 hover:text-white'
              }`}>
              {entry.label} <span className={active ? 'opacity-60' : 'opacity-35'}>{entry.count}</span>
            </button>
          );
        })}
      </div>

      {error && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.025] py-12 text-center">
          <Users size={28} className="mb-2 text-white/15" />
          <p className="text-xs font-bold text-white/45">{t('charactersTab.loadFailed')}</p>
          <button type="button" onClick={() => loadPage(1, true)}
            className="mt-3 rounded-xl bg-[rgb(var(--neon-rgb))] px-4 py-2 text-[11px] font-black text-black active:scale-95">
            {t('charactersTab.retry')}
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {visible.map((character) => (
              <CharacterCard key={character.alId} character={character} onOpen={setSelected} />
            ))}
            {loading && items.length === 0 && Array.from({ length: SKELETON_COUNT }).map((_, i) => <SkeletonCard key={`skeleton-${i}`} />)}
            {loading && items.length > 0 && Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={`more-${i}`} />)}
          </div>

          {!loading && items.length === 0 && !error && (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Users size={32} className="mb-2 text-white/15" />
              <p className="text-xs font-bold text-white/40">{t('charactersTab.noCharacters')}</p>
            </div>
          )}

          {!loading && items.length > 0 && visible.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Search size={28} className="mb-2 text-white/15" />
              <p className="text-xs font-bold text-white/40">{t('charactersTab.noResults')}</p>
            </div>
          )}

          {hasNext && !loading && <div ref={sentinelRef} className="h-8" aria-hidden="true" />}
          {hasNext && !loading && (
            <button type="button" onClick={() => loadPage(page + 1)}
              className="mx-auto mt-2 flex h-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.035] px-5 text-[11px] font-black text-white/55 active:scale-95">
              {t('charactersTab.showMore')}
            </button>
          )}
        </>
      )}

      <CharacterModal selected={selected} onClose={() => setSelected(null)} type={kind} />
    </div>
  );
}
