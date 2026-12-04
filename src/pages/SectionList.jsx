import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { browse, currentSeason } from '../lib/anilist'
import { Grid, GridSkeleton, MediaCard, PageTitle, ErrorBox } from '../components/ui'

function nextSeason() {
  const { season, year } = currentSeason()
  const order = ['WINTER', 'SPRING', 'SUMMER', 'FALL']
  const i = order.indexOf(season)
  return i === 3 ? { season: 'WINTER', year: year + 1 } : { season: order[i + 1], year }
}

const MODES = {
  trending: { title: 'الرائج الآن', args: { kind: 'anime', sort: 'TRENDING_DESC' } },
  popular: { title: 'الأكثر شعبية', args: { kind: 'anime', sort: 'POPULARITY_DESC' } },
  top: { title: 'الأعلى تقييماً', args: { kind: 'anime', sort: 'SCORE_DESC' } },
  upcoming: { title: 'قادم الموسم القادم', args: () => ({ kind: 'anime', sort: 'POPULARITY_DESC', season: nextSeason().season, seasonYear: nextSeason().year }) },
  manga: { title: 'مانجا رائجة', args: { kind: 'manga', sort: 'TRENDING_DESC' } },
  manhwa: { title: 'مانهوا رائجة', args: { kind: 'manhwa', sort: 'TRENDING_DESC' } },
  manhua: { title: 'مانها رائجة', args: { kind: 'manhua', sort: 'TRENDING_DESC' } },
}

export default function SectionList() {
  const { mode } = useParams()
  const def = MODES[mode] || MODES.trending
  const [items, setItems] = useState(null)
  const [page, setPage] = useState(1)
  const [hasNext, setHasNext] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const get = async (p) => {
    setLoading(true); setError(null)
    try {
      const args = typeof def.args === 'function' ? def.args() : def.args
      const r = await browse({ ...args, page: p, perPage: 30 })
      setItems((o) => (p === 1 ? r.items : [...(o || []), ...r.items]))
      setHasNext(r.hasNext); setPage(p)
    } catch (e) { setError(e) }
    setLoading(false)
  }
  useEffect(() => { setItems(null); get(1) }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <PageTitle>{def.title}</PageTitle>
      <div className="px-4">
        {error && !items ? <ErrorBox onRetry={() => get(1)} /> : !items ? <GridSkeleton /> : (
          <>
            <Grid>{items.map((m, i) => <MediaCard key={m.id + '-' + i} m={m} />)}</Grid>
            {loading && <div className="mt-3"><GridSkeleton n={6} /></div>}
            {hasNext && !loading && <button onClick={() => get(page + 1)} className="mx-auto my-6 block rounded-xl border border-line bg-panel px-6 py-2.5 text-sm font-bold">تحميل المزيد</button>}
          </>
        )}
      </div>
    </div>
  )
}
