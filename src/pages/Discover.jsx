import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { browse, GENRES, GENRE_LABEL, FORMAT_LABEL, STATUS_LABEL, KIND_LABEL } from '../lib/anilist'
import { Grid, GridSkeleton, MediaCard, Chip, ErrorBox, Empty } from '../components/ui'

const SORTS = {
  TRENDING_DESC: 'الأكثر رواجاً', POPULARITY_DESC: 'الأكثر شعبية', SCORE_DESC: 'الأعلى تقييماً',
  START_DATE_DESC: 'الأحدث صدوراً', UPDATED_AT_DESC: 'آخر تحديث', TITLE_ROMAJI: 'أبجدياً',
}
const ANIME_FORMATS = ['TV', 'MOVIE', 'ONA', 'OVA', 'SPECIAL', 'TV_SHORT']
const MANGA_FORMATS = ['MANGA', 'ONE_SHOT', 'NOVEL']
const DEFAULTS = { genre: '', format: '', status: '', sort: 'TRENDING_DESC', year: '' }

const load = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k)) ?? d } catch { return d } }
const save = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } }

export default function Discover({ fixedKind }) {
  const [params] = useSearchParams()
  const store = `zord_discover_${fixedKind || 'all'}`
  const kinds = fixedKind === 'anime' ? ['anime'] : fixedKind === 'manga' ? ['manga', 'manhwa', 'manhua'] : ['anime', 'manga', 'manhwa', 'manhua']
  const [kind, setKind] = useState(() => load(store + '_kind', kinds[0]))
  const [q, setQ] = useState(() => load(store + '_q', ''))
  const [debounced, setDebounced] = useState(q)
  const [f, setF] = useState(() => load(store + '_f', DEFAULTS))
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState(() => load(store + '_items', null))
  const [page, setPage] = useState(() => load(store + '_page', 1))
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const inputRef = useRef(null)
  const first = useRef(true)

  useEffect(() => { if (params.get('focus')) inputRef.current?.focus() }, [params])
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 400); return () => clearTimeout(t) }, [q])
  useEffect(() => { save(store + '_kind', kind); save(store + '_q', q); save(store + '_f', f) }, [kind, q, f, store])

  const fetchPage = async (p, replace) => {
    setLoading(true); setError(null)
    try {
      const res = await browse({
        kind, page: p, perPage: 30, search: debounced || undefined,
        genre: f.genre || undefined, format: f.format || undefined, status: f.status || undefined,
        sort: debounced && f.sort === 'TRENDING_DESC' ? 'SEARCH_MATCH' : f.sort, year: f.year || undefined,
      })
      setItems((old) => {
        const next = replace ? res.items : [...(old || []), ...res.items]
        save(store + '_items', next); return next
      })
      setPage(p); save(store + '_page', p)
      setHasNext(res.hasNext)
    } catch (e) { setError(e) }
    setLoading(false)
  }

  useEffect(() => {
    // keep the restored list on first mount (coming back to the page)
    if (first.current && items) { first.current = false; setHasNext(true); return }
    first.current = false
    fetchPage(1, true)
  }, [kind, debounced, f]) // eslint-disable-line react-hooks/exhaustive-deps

  const isAnime = kind === 'anime'
  const activeCount = Object.entries(f).filter(([k, v]) => v && v !== DEFAULTS[k]).length
  const set = (k, v) => setF((o) => ({ ...o, [k]: o[k] === v ? DEFAULTS[k] : v }))
  const years = Array.from({ length: 40 }, (_, i) => new Date().getFullYear() + 1 - i)

  return (
    <div className="px-4 pt-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-mute" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بأي اسم: عربي، إنجليزي، روماجي، اختصار…"
            className="w-full rounded-xl border border-line bg-panel py-3 pr-10 pl-9 text-sm outline-none focus:border-crimson" />
          {q && <button onClick={() => setQ('')} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute"><X size={16} /></button>}
        </div>
        <button onClick={() => setOpen((o) => !o)} className={`relative rounded-xl border px-3 ${open || activeCount ? 'border-crimson bg-crimson/15 text-crimson' : 'border-line bg-panel'}`}>
          <SlidersHorizontal size={18} />
          {activeCount > 0 && <span className="absolute -top-1.5 -left-1.5 rounded-full bg-crimson px-1.5 text-[10px] font-bold text-white">{activeCount}</span>}
        </button>
      </div>

      {kinds.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {kinds.map((k) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k]}</Chip>)}
        </div>
      )}

      {open && (
        <div className="mt-3 space-y-3 rounded-2xl border border-line bg-panel p-3">
          <FilterRow label="الترتيب">
            {Object.entries(SORTS).map(([k, v]) => <Chip key={k} active={f.sort === k} onClick={() => setF((o) => ({ ...o, sort: k }))}>{v}</Chip>)}
          </FilterRow>
          <FilterRow label="التصنيف">
            {GENRES.map((g) => <Chip key={g} active={f.genre === g} onClick={() => set('genre', g)}>{GENRE_LABEL[g]}</Chip>)}
          </FilterRow>
          <FilterRow label="النوع">
            {(isAnime ? ANIME_FORMATS : MANGA_FORMATS).map((x) => <Chip key={x} active={f.format === x} onClick={() => set('format', x)}>{FORMAT_LABEL[x]}</Chip>)}
          </FilterRow>
          <FilterRow label="الحالة">
            {Object.entries(STATUS_LABEL).map(([k, v]) => <Chip key={k} active={f.status === k} onClick={() => set('status', k)}>{v}</Chip>)}
          </FilterRow>
          <FilterRow label="السنة">
            {years.map((y) => <Chip key={y} active={String(f.year) === String(y)} onClick={() => set('year', y)}>{y}</Chip>)}
          </FilterRow>
          {activeCount > 0 && <button onClick={() => setF(DEFAULTS)} className="text-xs font-bold text-red-400">إعادة تعيين الفلاتر</button>}
        </div>
      )}

      <div className="mt-4">
        {error && !items?.length ? <ErrorBox onRetry={() => fetchPage(1, true)} />
          : !items ? <GridSkeleton />
            : !items.length && !loading ? <Empty icon="🔍" title="لا توجد نتائج" hint="جرّب اسماً آخر أو أزل بعض الفلاتر" />
              : (
                <>
                  <Grid>{items.map((m, i) => <MediaCard key={m.id + '-' + i} m={m} />)}</Grid>
                  {loading && <div className="mt-3"><GridSkeleton n={6} /></div>}
                  {hasNext && !loading && (
                    <button onClick={() => fetchPage(page + 1, false)} className="mx-auto my-6 block rounded-xl border border-line bg-panel px-6 py-2.5 text-sm font-bold">تحميل المزيد</button>
                  )}
                </>
              )}
      </div>
    </div>
  )
}

function FilterRow({ label, children }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold text-mute">{label}</p>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">{children}</div>
    </div>
  )
}
