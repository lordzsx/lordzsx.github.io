import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { airingBetween, displayTitle, FORMAT_LABEL } from '../lib/anilist'
import { useAsync } from '../lib/useAsync'
import { useStore } from '../lib/store'
import { Chip, ErrorBox, PageTitle, Spinner, Empty, detailPath } from '../components/ui'

const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

function startOfWeek(d = new Date()) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - x.getDay()); return x
}

export default function Schedule() {
  const today = new Date().getDay()
  const [day, setDay] = useState(today)
  const [onlyMine, setOnlyMine] = useState(false)
  const activeRef = useRef(null)
  useEffect(() => { activeRef.current?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [day])
  const { library, isSubscribed } = useStore()
  const week = startOfWeek()
  const from = Math.floor(week.getTime() / 1000)
  const { data, error, loading, retry } = useAsync(() => airingBetween(from - 1, from + 7 * 86400), [from])

  const mine = useMemo(() => new Set(library.filter((e) => e.section === 'anime').map((e) => e.anilist_id)), [library])
  const list = useMemo(() => {
    if (!data) return []
    return data.filter((a) => new Date(a.airingAt * 1000).getDay() === day && (!onlyMine || mine.has(a.media.id)))
  }, [data, day, onlyMine, mine])

  return (
    <div>
      <PageTitle>جدول البث</PageTitle>
      <p className="px-4 text-xs text-mute">{new Date().toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} — الأوقات بتوقيت جهازك</p>
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-4">
        {DAYS.map((d, i) => {
          const date = new Date(week); date.setDate(week.getDate() + i)
          return (
            <button key={i} ref={day === i ? activeRef : null} onClick={() => setDay(i)} className={`shrink-0 rounded-xl border px-3 py-2 text-center ${day === i ? 'btn-primary border-transparent text-white' : 'border-line bg-panel'}`}>
              <p className="text-xs font-extrabold">{i === today ? 'اليوم' : d}</p>
              <p className="text-[10px] opacity-75">{date.getDate()}/{date.getMonth() + 1}</p>
            </button>
          )
        })}
      </div>
      <div className="mt-3 px-4"><Chip active={onlyMine} onClick={() => setOnlyMine((x) => !x)}>من مكتبتي فقط</Chip></div>
      <div className="px-4 pt-3">
        {loading ? <Spinner /> : error ? <ErrorBox onRetry={retry} /> : list.length === 0 ? <Empty icon="🗓️" title="لا يوجد بث في هذا اليوم" /> : (
          <div className="space-y-2">
            {list.map((a) => {
              const t = new Date(a.airingAt * 1000)
              const aired = t < new Date()
              return (
                <Link key={a.id} to={detailPath(a.media)} className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-2.5">
                  <div className="w-14 shrink-0 text-center">
                    <p className={`text-sm font-extrabold ${aired ? 'text-mute' : 'text-ember'}`}>{t.toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' })}</p>
                    <p className="text-[10px] text-mute">{aired ? 'عُرضت' : 'قادمة'}</p>
                  </div>
                  <img src={a.media.coverImage?.large} alt="" loading="lazy" className="h-16 w-12 shrink-0 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold" dir="auto">{displayTitle(a.media)}</p>
                    <p className="text-xs text-mute">الحلقة {a.episode}{a.media.episodes ? ` من ${a.media.episodes}` : ''} • {FORMAT_LABEL[a.media.format]}</p>
                  </div>
                  {mine.has(a.media.id) && <span className="h-2 w-2 rounded-full bg-emerald-500" />}
                  {isSubscribed(a.media) && <Bell size={14} className="text-amber-300" fill="currentColor" />}
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
