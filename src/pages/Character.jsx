import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Heart } from 'lucide-react'
import { getCharacter, cleanDescription } from '../lib/anilist'
import { useAsync } from '../lib/useAsync'
import { Grid, MediaCard, Spinner, ErrorBox, ImageViewer } from '../components/ui'

const ROLE = { MAIN: 'رئيسية', SUPPORTING: 'ثانوية', BACKGROUND: 'خلفية' }

export default function Character() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: c, error, loading, retry } = useAsync(() => getCharacter(id), [id])
  const [viewer, setViewer] = useState(false)
  const [more, setMore] = useState(false)

  if (loading) return <Spinner className="min-h-[70vh] items-center" />
  if (error || !c) return <ErrorBox message="تعذّر تحميل بيانات الشخصية" onRetry={retry} />

  // strip spoiler blocks (~!...!~) from AniList descriptions
  const desc = cleanDescription((c.description || '').replace(/~!([\s\S]*?)!~/g, ''))
    .replace(/__(.*?)__/g, '$1').replace(/\*\*(.*?)\*\*/g, '$1')
  const media = (c.media?.edges || []).filter((e) => e.node && !e.node.isAdult)

  return (
    <div className="px-4 pt-3 pb-6">
      <button onClick={() => nav(-1)} aria-label="رجوع" className="mb-3 rounded-full border border-line bg-panel p-2"><ArrowRight size={18} /></button>
      <div className="flex gap-4">
        <button onClick={() => setViewer(true)} className="shrink-0">
          <img src={c.image?.large} alt={c.name.full} className="h-52 w-36 rounded-2xl object-cover ring-2 ring-crimson" />
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold" dir="auto">{c.name.full}</h1>
          {c.name.native && <p className="text-sm text-mute">{c.name.native}</p>}
          {c.name.alternative?.filter(Boolean).length > 0 && <p className="mt-1 text-[11px] text-mute" dir="auto">{c.name.alternative.filter(Boolean).join(' • ')}</p>}
          <div className="mt-3 space-y-1 text-sm">
            {c.gender && <p><span className="text-mute">الجنس: </span>{c.gender === 'Male' ? 'ذكر' : c.gender === 'Female' ? 'أنثى' : c.gender}</p>}
            {c.age && <p><span className="text-mute">العمر: </span>{c.age}</p>}
            {c.dateOfBirth?.month && <p><span className="text-mute">الميلاد: </span>{c.dateOfBirth.day}/{c.dateOfBirth.month}</p>}
            {c.bloodType && <p><span className="text-mute">فصيلة الدم: </span>{c.bloodType}</p>}
            <p className="flex items-center gap-1 text-crimson"><Heart size={14} fill="currentColor" /> {c.favourites?.toLocaleString('ar')}</p>
          </div>
        </div>
      </div>

      {desc && (
        <section className="mt-5">
          <h3 className="mb-2 font-extrabold">نبذة</h3>
          <p className={`whitespace-pre-line text-sm leading-7 text-ink/85 ${more ? '' : 'line-clamp-3'}`} dir="auto">{desc}</p>
          {desc.length > 200 && <button onClick={() => setMore((x) => !x)} className="mt-1 text-xs font-bold text-ember">{more ? 'عرض أقل' : 'اقرأ المزيد'}</button>}
        </section>
      )}

      {media.length > 0 && (
        <section className="mt-6">
          <h3 className="mb-3 font-extrabold">يظهر في</h3>
          <Grid>{media.map((e) => <MediaCard key={e.node.id} m={e.node} sub={`شخصية ${ROLE[e.characterRole] || ''}`} />)}</Grid>
        </section>
      )}

      {viewer && <ImageViewer src={c.image?.large} title={c.name.full} onClose={() => setViewer(false)} />}
    </div>
  )
}
