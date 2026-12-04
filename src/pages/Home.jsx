import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Info, Plus, Star, Flame, Tv, CalendarClock, BookOpen, Crown, Trophy } from 'lucide-react'
import { homeFeed, currentSeason, displayTitle, score10, cleanDescription, FORMAT_LABEL, GENRE_LABEL, formatCountdown } from '../lib/anilist'
import { useAsync } from '../lib/useAsync'
import { useStore, statusLabel } from '../lib/store'
import { Rail, detailPath, ErrorBox } from '../components/ui'

function nextSeason() {
  const { season, year } = currentSeason()
  const order = ['WINTER', 'SPRING', 'SUMMER', 'FALL']
  const i = order.indexOf(season)
  return i === 3 ? { season: 'WINTER', year: year + 1 } : { season: order[i + 1], year }
}

function Hero({ items }) {
  const [i, setI] = useState(0)
  const { entryFor, setStatus } = useStore()
  useEffect(() => {
    if (!items?.length) return
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 6500)
    return () => clearInterval(t)
  }, [items])
  if (!items?.length) return <div className="skeleton h-[420px] w-full" />
  const m = items[i]
  const entry = entryFor(m)
  return (
    <div className="relative h-[440px] overflow-hidden sm:h-[480px]">
      {items.map((x, k) => (
        <img key={x.id} src={x.bannerImage || x.coverImage?.extraLarge} alt=""
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${k === i ? 'opacity-100' : 'opacity-0'}`} />
      ))}
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/70 to-black/10" />
      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-8">
        <div className="flex items-end gap-4">
          <img src={m.coverImage?.large} alt="" className="hidden h-44 w-32 rounded-xl object-cover shadow-2xl ring-1 ring-line sm:block" />
          <div className="min-w-0 flex-1">
            <span className="mb-2 inline-flex items-center gap-1 rounded-md bg-crimson/90 px-2 py-0.5 text-[11px] font-bold text-white"><Flame size={12} /> رائج الآن</span>
            <h2 className="text-2xl font-extrabold leading-tight drop-shadow sm:text-3xl" dir="auto">{displayTitle(m)}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-mute">
              <span>{FORMAT_LABEL[m.format]}</span>
              {score10(m) && <span className="flex items-center gap-0.5 text-amber-300"><Star size={11} fill="currentColor" />{score10(m)}</span>}
              {m.seasonYear && <span>{m.seasonYear}</span>}
              {m.episodes && <span>{m.episodes} حلقة</span>}
              {m.nextAiringEpisode && <span className="text-emerald-400">الحلقة {m.nextAiringEpisode.episode} بعد {formatCountdown(m.nextAiringEpisode.timeUntilAiring)}</span>}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {m.genres?.slice(0, 3).map((g) => <span key={g} className="rounded-md border border-line bg-black/40 px-2 py-0.5 text-[10px]">{GENRE_LABEL[g] || g}</span>)}
            </div>
            <p className="mt-2 text-xs leading-5 text-ink/80 line-clamp-2" dir="auto">{cleanDescription(m.description)}</p>
            <div className="mt-3 flex gap-2">
              <Link to={detailPath(m)} className="btn-primary flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-extrabold text-white"><Info size={16} /> التفاصيل</Link>
              <button onClick={() => !entry && setStatus(m, 'planning')}
                className="flex items-center gap-1.5 rounded-xl border border-line bg-black/50 px-4 py-2.5 text-sm font-bold backdrop-blur">
                {entry ? statusLabel(entry.status, 'anime') : (<><Plus size={16} /> مشاهدة لاحقاً</>)}
              </button>
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-center gap-1.5">
          {items.map((_, k) => (
            <button key={k} aria-label={`شريحة ${k + 1}`} onClick={() => setI(k)} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-6 bg-crimson' : 'w-1.5 bg-white/30'}`} />
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  const cur = currentSeason()
  const nxt = nextSeason()
  const feed = useAsync(() => homeFeed({ cur, nxt }), [])
  const d = feed.data || {}
  const L = feed.loading

  const hero = d.trending?.filter((m) => m.bannerImage).slice(0, 6)

  if (feed.error) return <ErrorBox message="تعذّر تحميل الصفحة الرئيسية" onRetry={feed.retry} />

  return (
    <div>
      <Hero items={hero} />
      <Rail title="الرائج الآن" icon={<Flame size={18} className="text-ember" />} items={d.trending} loading={L} moreTo="/discover/section/trending" />
      <Rail title="يُعرض هذا الموسم" icon={<Tv size={18} className="text-ember" />} items={d.airing} loading={L} moreTo="/seasons" />
      <Rail title="قادم الموسم القادم" icon={<CalendarClock size={18} className="text-ember" />} items={d.upcoming} loading={L} moreTo="/discover/section/upcoming" />
      <Rail title="مانجا رائجة" icon={<BookOpen size={18} className="text-ember" />} items={d.manga} loading={L} moreTo="/discover/section/manga" />
      <Rail title="مانهوا رائجة" icon={<BookOpen size={18} className="text-sky-400" />} items={d.manhwa} loading={L} moreTo="/discover/section/manhwa" />
      <Rail title="مانها رائجة" icon={<BookOpen size={18} className="text-amber-400" />} items={d.manhua} loading={L} moreTo="/discover/section/manhua" />
      <Rail title="الأعلى تقييماً" icon={<Trophy size={18} className="text-amber-300" />} items={d.top} loading={L} moreTo="/discover/section/top" />
      <div className="px-4 pt-8 pb-4 text-center">
        <Link to="/discover" className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel px-5 py-3 text-sm font-bold"><Crown size={16} className="text-ember" /> استكشف كل الأعمال</Link>
      </div>
    </div>
  )
}
