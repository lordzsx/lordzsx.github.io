import { useEffect, useMemo, useState } from 'react'
import { airingBetween, browse, timeAgo } from '../lib/anilist'
import { useAsync } from '../lib/useAsync'
import { useStore } from '../lib/store'
import { Chip, Grid, GridSkeleton, MediaCard, ErrorBox, Empty, PageTitle } from '../components/ui'

const TABS = [['episodes', 'أحدث الحلقات'], ['new', 'أعمال جديدة'], ['mine', 'ما أتابعه']]

function useNowTick(ms = 60000) {
  const [, setT] = useState(0)
  useEffect(() => { const i = setInterval(() => setT((x) => x + 1), ms); return () => clearInterval(i) }, [ms])
}

export default function Latest() {
  const [tab, setTab] = useState(() => localStorage.getItem('zord_latest_tab') || 'episodes')
  const [kind, setKind] = useState(() => localStorage.getItem('zord_latest_kind') || 'anime')
  useEffect(() => { localStorage.setItem('zord_latest_tab', tab); localStorage.setItem('zord_latest_kind', kind) }, [tab, kind])
  useNowTick()

  return (
    <div>
      <PageTitle>الأحدث</PageTitle>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
        {TABS.map(([k, v]) => <Chip key={k} active={tab === k} onClick={() => setTab(k)}>{v}</Chip>)}
      </div>
      {tab === 'new' && (
        <div className="mt-2 flex gap-2 px-4">
          <Chip active={kind === 'anime'} onClick={() => setKind('anime')}>أنمي</Chip>
          <Chip active={kind === 'manga'} onClick={() => setKind('manga')}>مانجا</Chip>
          <Chip active={kind === 'manhwa'} onClick={() => setKind('manhwa')}>مانهوا</Chip>
        </div>
      )}
      <div className="px-4 pt-4">
        {tab === 'episodes' && <Episodes />}
        {tab === 'new' && <NewWorks kind={kind} />}
        {tab === 'mine' && <Mine />}
      </div>
    </div>
  )
}

function useRecentEpisodes() {
  return useAsync(async () => {
    const now = Math.floor(Date.now() / 1000)
    const list = await airingBetween(now - 3 * 86400, now, 'TIME_DESC')
    // one card per work: keep only its newest aired episode
    const seen = new Set()
    return list.filter((a) => (seen.has(a.media.id) ? false : seen.add(a.media.id)))
  }, [])
}

function Episodes() {
  const { data, error, loading, retry } = useRecentEpisodes()
  if (loading) return <GridSkeleton />
  if (error) return <ErrorBox onRetry={retry} />
  if (!data.length) return <Empty icon="📺" title="لا توجد حلقات جديدة" />
  const now = Date.now() / 1000
  return (
    <Grid>
      {data.map((a) => (
        <div key={a.id} className="relative">
          <MediaCard m={a.media} badge={`ح ${a.episode}`} sub={timeAgo(a.airingAt)} />
          {now - a.airingAt < 86400 && <span className="absolute top-8 right-1.5 rounded bg-crimson px-1.5 text-[9px] font-extrabold text-white">جديد</span>}
        </div>
      ))}
    </Grid>
  )
}

function NewWorks({ kind }) {
  const { data, error, loading, retry } = useAsync(
    () => browse({ kind, sort: 'START_DATE_DESC', status: 'RELEASING', perPage: 30 }), [kind])
  if (loading) return <GridSkeleton />
  if (error) return <ErrorBox onRetry={retry} />
  return <Grid>{data.items.map((m) => <MediaCard key={m.id} m={m} />)}</Grid>
}

function Mine() {
  const { library } = useStore()
  const { data, error, loading, retry } = useRecentEpisodes()
  const watching = useMemo(() => new Set(library.filter((e) => e.section === 'anime' && e.status === 'current').map((e) => e.anilist_id)), [library])
  if (loading) return <GridSkeleton />
  if (error) return <ErrorBox onRetry={retry} />
  const mine = data.filter((a) => watching.has(a.media.id))
  if (!mine.length) return <Empty icon="👀" title="لا جديد في ما تشاهده" hint="الأعمال التي حالتها «يشاهد حالياً» وتُعرض الآن تظهر هنا عند نزول حلقة جديدة" />
  return <Grid>{mine.map((a) => <MediaCard key={a.id} m={a.media} badge={`ح ${a.episode}`} sub={timeAgo(a.airingAt)} />)}</Grid>
}
