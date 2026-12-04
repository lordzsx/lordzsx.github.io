import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, MoreVertical, Heart, Bell, Clock, Trash2, Check } from 'lucide-react'
import { useStore, STATUSES, statusLabel, STATUS_DOT, mediaFromEntry } from '../lib/store'
import { KIND_LABEL } from '../lib/anilist'
import { Chip, Grid, Empty, Sheet, Spinner } from '../components/ui'

const SORTS = { updated: 'آخر تحديث', title: 'الاسم', score: 'التقييم', progress: 'التقدم' }

export default function Library() {
  const store = useStore()
  const { library, favorites, subs, loaded } = store
  const [section, setSection] = useState(() => sessionStorage.getItem('zord_lib_section') || 'anime')
  const [status, setStatus] = useState('all')
  const [flag, setFlag] = useState('') // fav | sub | soon
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('updated')
  const [menu, setMenu] = useState(null)

  const pick = (s) => { setSection(s); sessionStorage.setItem('zord_lib_section', s); setStatus('all'); setFlag('') }

  const inSection = useMemo(() => library.filter((e) => e.section === section), [library, section])
  const counts = useMemo(() => {
    const c = { all: inSection.length }
    STATUSES.forEach((s) => { c[s] = inSection.filter((e) => e.status === s).length })
    return c
  }, [inSection])

  const favSet = new Set(favorites.filter((f) => f.type === section).map((f) => f.anilist_id))
  const subSet = new Set(subs.filter((s) => s.media_type === section).map((s) => s.anilist_id))

  const list = useMemo(() => {
    let l = inSection
    if (status !== 'all') l = l.filter((e) => e.status === status)
    if (flag === 'fav') l = l.filter((e) => favSet.has(e.anilist_id))
    if (flag === 'sub') l = l.filter((e) => subSet.has(e.anilist_id))
    if (flag === 'soon') l = l.filter((e) => e.release_status === 'NOT_YET_RELEASED')
    if (q.trim()) {
      const n = (s) => (s || '').toLowerCase().replace(/[^a-z0-9؀-ۿ]/g, '')
      const nq = n(q)
      l = l.filter((e) => n(e.title).includes(nq))
    }
    const by = {
      updated: (a, b) => new Date(b.updated_date) - new Date(a.updated_date),
      title: (a, b) => a.title.localeCompare(b.title),
      score: (a, b) => (b.score || 0) - (a.score || 0),
      progress: (a, b) => (b.progress || 0) - (a.progress || 0),
    }[sort]
    return [...l].sort(by)
  }, [inSection, status, flag, q, sort, favorites, subs]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!loaded) return <Spinner className="min-h-[60vh] items-center" />

  return (
    <div>
      <div className="sticky top-[57px] z-30 border-b border-line bg-bg/95 px-4 pt-3 pb-2 backdrop-blur">
        <div className="grid grid-cols-2 gap-2">
          {['anime', 'manga'].map((s) => (
            <button key={s} onClick={() => pick(s)} className={`rounded-xl py-2.5 text-sm font-extrabold ${section === s ? 'btn-primary text-white' : 'border border-line bg-panel text-mute'}`}>
              {s === 'anime' ? 'الأنمي' : 'المانجا والمانهوا'} <span className="opacity-80">({library.filter((e) => e.section === s).length})</span>
            </button>
          ))}
        </div>
        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
          <Chip active={status === 'all'} onClick={() => setStatus('all')}>الكل {counts.all}</Chip>
          {STATUSES.map((s) => <Chip key={s} active={status === s} onClick={() => setStatus(s)}>{statusLabel(s, section)} {counts[s]}</Chip>)}
        </div>
        <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto">
          <Chip active={flag === 'fav'} onClick={() => setFlag(flag === 'fav' ? '' : 'fav')}><Heart size={12} className="inline" /> المفضلة</Chip>
          <Chip active={flag === 'sub'} onClick={() => setFlag(flag === 'sub' ? '' : 'sub')}><Bell size={12} className="inline" /> اشتراك</Chip>
          <Chip active={flag === 'soon'} onClick={() => setFlag(flag === 'soon' ? '' : 'soon')}><Clock size={12} className="inline" /> قريباً</Chip>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="mr-auto shrink-0 rounded-full border border-line bg-panel px-3 py-1.5 text-xs font-bold outline-none">
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>

      <div className="px-4 pt-3">
        {inSection.length > 0 && (
          <div className="relative mb-3">
            <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-mute" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في مكتبتك" className="w-full rounded-xl border border-line bg-panel py-2.5 pr-9 pl-3 text-sm outline-none focus:border-crimson" />
          </div>
        )}

        {inSection.length === 0 ? (
          <Empty icon="📚" title="مكتبتك فارغة" hint="افتح أي عمل واضغط «أضف للمكتبة»"
            action={<Link to="/discover" className="btn-primary mt-4 rounded-xl px-5 py-2.5 text-sm font-bold text-white">استكشف الأعمال</Link>} />
        ) : list.length === 0 ? (
          <Empty icon="🔎" title="لا توجد أعمال هنا" hint="غيّر الفلتر أو الحالة" />
        ) : (
          <Grid>
            {list.map((e) => {
              const total = e.section === 'anime' ? e.episodes : e.chapters
              const pct = total ? Math.min(100, Math.round(((e.progress || 0) / total) * 100)) : 0
              return (
                <div key={e.id} className="relative">
                  <Link to={`/discover/${e.section}/${e.anilist_id}`} className="block" onContextMenu={(ev) => { ev.preventDefault(); setMenu(e) }}>
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-panel2 ring-1 ring-line">
                      <img src={e.image_url} alt={e.title} loading="lazy" className="h-full w-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/90 to-transparent" />
                      <span className={`absolute bottom-2 right-2 h-2.5 w-2.5 rounded-full ring-2 ring-black ${STATUS_DOT[e.status]}`} />
                      {favSet.has(e.anilist_id) && <span className="absolute top-1.5 right-1.5 text-xs">❤️</span>}
                      {subSet.has(e.anilist_id) && <Bell size={13} className="absolute top-9 left-2 text-amber-300" fill="currentColor" />}
                      <span className="absolute bottom-1.5 left-1.5 text-[10px] font-bold text-white/90">{e.progress || 0}{total ? `/${total}` : ''}</span>
                      {total ? <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10"><div className="h-full bg-crimson" style={{ width: `${pct}%` }} /></div> : null}
                    </div>
                    <p className="mt-1.5 text-[12px] font-semibold leading-tight line-clamp-2" dir="auto">{e.title}</p>
                    <p className="text-[10px] text-mute">{KIND_LABEL[e.type] || ''} • {statusLabel(e.status, e.section)}</p>
                  </Link>
                  <button aria-label="خيارات" onClick={() => setMenu(e)} className="absolute top-1 left-1 rounded-full bg-black/70 p-1.5"><MoreVertical size={14} /></button>
                </div>
              )
            })}
          </Grid>
        )}
      </div>

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu && (() => {
          const m = mediaFromEntry(menu)
          const fav = favSet.has(menu.anilist_id)
          const sub = subSet.has(menu.anilist_id)
          return (
            <div className="grid gap-2">
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => store.toggleFavorite(m)} className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-bold ${fav ? 'border-crimson bg-crimson/10 text-crimson' : 'border-line bg-panel2'}`}><Heart size={16} fill={fav ? 'currentColor' : 'none'} /> المفضلة</button>
                <button onClick={() => store.toggleSubscribe(m)} className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-bold ${sub ? 'border-amber-400 bg-amber-400/10 text-amber-300' : 'border-line bg-panel2'}`}><Bell size={16} fill={sub ? 'currentColor' : 'none'} /> اشتراك</button>
              </div>
              {STATUSES.map((s) => (
                <button key={s} onClick={async () => { await store.setStatus(m, s); setMenu(null) }}
                  className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-bold ${menu.status === s ? 'border-crimson bg-crimson/10' : 'border-line bg-panel2'}`}>
                  <span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s]}`} />{statusLabel(s, menu.section)}</span>
                  {menu.status === s && <Check size={16} className="text-crimson" />}
                </button>
              ))}
              <button onClick={async () => { await store.removeEntry(menu); setMenu(null) }} className="flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-red-400"><Trash2 size={16} /> إزالة من المكتبة</button>
            </div>
          )
        })()}
      </Sheet>
    </div>
  )
}
