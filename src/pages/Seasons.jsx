import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { browse, currentSeason, SEASON_LABEL, FORMAT_LABEL } from '../lib/anilist'
import { Chip, Grid, GridSkeleton, MediaCard, ErrorBox, PageTitle, Empty } from '../components/ui'

const ORDER = ['WINTER', 'SPRING', 'SUMMER', 'FALL']
const FORMATS = ['', 'TV', 'MOVIE', 'ONA', 'OVA', 'SPECIAL']

export default function Seasons() {
  const [params, setParams] = useSearchParams()
  const cur = currentSeason()
  const season = params.get('season') || cur.season
  const year = Number(params.get('year') || cur.year)
  const [format, setFormat] = useState('')
  const [items, setItems] = useState(null)
  const [page, setPage] = useState(1)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const get = async (p) => {
    setLoading(true); setError(null)
    try {
      const r = await browse({ kind: 'anime', season, seasonYear: year, format: format || undefined, sort: 'POPULARITY_DESC', page: p, perPage: 30 })
      setItems((o) => (p === 1 ? r.items : [...(o || []), ...r.items])); setHasNext(r.hasNext); setPage(p)
    } catch (e) { setError(e) }
    setLoading(false)
  }
  useEffect(() => { setItems(null); get(1) }, [season, year, format]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (s, y) => setParams({ season: s, year: String(y) })
  const shift = (d) => {
    let i = ORDER.indexOf(season) + d, y = year
    if (i < 0) { i = 3; y-- } if (i > 3) { i = 0; y++ }
    go(ORDER[i], y)
  }

  return (
    <div>
      <PageTitle action={<Link to="/seasons/years" className="text-xs font-bold text-ember">كل السنوات</Link>}>المواسم</PageTitle>
      <div className="flex items-center justify-between gap-2 px-4">
        <button onClick={() => shift(-1)} className="rounded-xl border border-line bg-panel px-3 py-2 text-sm">→ السابق</button>
        <p className="text-lg font-extrabold">{SEASON_LABEL[season]} {year}</p>
        <button onClick={() => shift(1)} className="rounded-xl border border-line bg-panel px-3 py-2 text-sm">التالي ←</button>
      </div>
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-4">
        {ORDER.map((s) => <Chip key={s} active={season === s} onClick={() => go(s, year)}>{SEASON_LABEL[s]}</Chip>)}
        <span className="mx-1 w-px shrink-0 bg-line" />
        {FORMATS.map((f) => <Chip key={f || 'all'} active={format === f} onClick={() => setFormat(f)}>{f ? FORMAT_LABEL[f] : 'الكل'}</Chip>)}
      </div>
      <div className="px-4 pt-4">
        {error && !items ? <ErrorBox onRetry={() => get(1)} /> : !items ? <GridSkeleton /> : !items.length ? <Empty icon="🍂" title="لا توجد أعمال في هذا الموسم" /> : (
          <>
            <Grid>{items.map((m) => <MediaCard key={m.id} m={m} />)}</Grid>
            {loading && <div className="mt-3"><GridSkeleton n={6} /></div>}
            {hasNext && !loading && <button onClick={() => get(page + 1)} className="mx-auto my-6 block rounded-xl border border-line bg-panel px-6 py-2.5 text-sm font-bold">تحميل المزيد</button>}
          </>
        )}
      </div>
    </div>
  )
}

export function SeasonYears() {
  const now = new Date().getFullYear()
  const years = Array.from({ length: now + 2 - 1970 }, (_, i) => now + 1 - i)
  return (
    <div>
      <PageTitle>كل السنوات</PageTitle>
      <div className="space-y-2 px-4">
        {years.map((y) => (
          <div key={y} className="flex items-center gap-2 rounded-2xl border border-line bg-panel p-2.5">
            <span className="w-14 text-center font-extrabold">{y}</span>
            <div className="grid flex-1 grid-cols-4 gap-1.5">
              {ORDER.map((s) => (
                <Link key={s} to={`/seasons?season=${s}&year=${y}`} className="rounded-lg bg-panel2 py-2 text-center text-xs font-bold hover:bg-crimson/20">{SEASON_LABEL[s]}</Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
