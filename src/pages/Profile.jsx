import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, Pencil, Check, Tv, BookOpen, Heart, Bell, Trophy } from 'lucide-react'
import { useStore, rankFor } from '../lib/store'
import { supabase } from '../lib/supabase'
import { GENRE_LABEL } from '../lib/anilist'
import { ImageViewer } from '../components/ui'

export default function Profile() {
  const { user, profile, setProfile, library, favorites, subs, notify } = useStore()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [viewer, setViewer] = useState(false)
  const [busy, setBusy] = useState(false)
  const file = useRef(null)

  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0]
  const avatar = profile?.profile_image
  const rank = rankFor(library)

  const stats = useMemo(() => {
    const anime = library.filter((e) => e.section === 'anime')
    const manga = library.filter((e) => e.section === 'manga')
    const genres = {}
    library.forEach((e) => (e.genre || '').split(', ').filter(Boolean).forEach((g) => { genres[g] = (genres[g] || 0) + 1 }))
    const done = library.filter((e) => e.status === 'completed').length
    return {
      anime: anime.length, manga: manga.length, completed: done,
      episodes: anime.reduce((a, e) => a + (e.progress || 0), 0),
      chapters: manga.reduce((a, e) => a + (e.progress || 0), 0),
      rate: library.length ? Math.round((done / library.length) * 100) : 0,
      top: Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 5),
    }
  }, [library])

  const saveName = async () => {
    const v = name.trim()
    if (!v) return setEditing(false)
    const { data, error } = await supabase.from('profiles').update({ full_name: v }).eq('id', user.id).select().maybeSingle()
    if (error) return notify('تعذّر حفظ الاسم', 'err')
    await supabase.auth.updateUser({ data: { full_name: v } })
    setProfile(data || { ...profile, full_name: v }); setEditing(false); notify('تم حفظ الاسم')
  }

  const upload = async (f) => {
    if (!f) return
    if (f.size > 5 * 1024 * 1024) return notify('الصورة أكبر من 5 ميغابايت', 'warn')
    setBusy(true)
    const path = `${user.id}/avatar-${Date.now()}.${(f.name.split('.').pop() || 'jpg').toLowerCase()}`
    const up = await supabase.storage.from('public-files').upload(path, f, { upsert: true, contentType: f.type })
    if (up.error) { setBusy(false); return notify('تعذّر رفع الصورة: ' + up.error.message, 'err') }
    const url = supabase.storage.from('public-files').getPublicUrl(path).data.publicUrl
    const { data } = await supabase.from('profiles').update({ profile_image: url }).eq('id', user.id).select().maybeSingle()
    setProfile(data || { ...profile, profile_image: url }); setBusy(false); notify('تم تحديث الصورة')
  }

  return (
    <div className="px-4 pt-6 pb-6">
      <div className="flex flex-col items-center text-center">
        <div className="relative">
          <button onClick={() => avatar && setViewer(true)} className="block">
            {avatar
              ? <img src={avatar} alt="" className="h-32 w-32 rounded-full object-cover ring-4 ring-crimson/60 shadow-[0_0_30px_rgba(225,29,46,.4)]" />
              : <div className="flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-ember to-crimson text-5xl font-extrabold text-white ring-4 ring-crimson/40">{displayName?.[0]?.toUpperCase()}</div>}
          </button>
          <button onClick={() => file.current?.click()} aria-label="تغيير الصورة" className="absolute bottom-1 left-1 rounded-full border-2 border-bg bg-crimson p-2 text-white">
            {busy ? <span className="block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Camera size={16} />}
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
        </div>
        {editing ? (
          <div className="mt-3 flex gap-2">
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl border border-line bg-panel px-3 py-2 text-center outline-none focus:border-crimson" />
            <button onClick={saveName} className="rounded-xl bg-crimson px-3 text-white"><Check size={18} /></button>
          </div>
        ) : (
          <button onClick={() => { setName(displayName || ''); setEditing(true) }} className="mt-3 flex items-center gap-2 text-xl font-extrabold">{displayName} <Pencil size={14} className="text-mute" /></button>
        )}
        <p className="text-xs text-mute" dir="ltr">{user?.email}</p>
      </div>

      <div className="mt-5 rounded-2xl border border-crimson/40 bg-gradient-to-br from-crimson/15 to-transparent p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><Trophy className="text-amber-300" size={22} /><span className="text-lg font-extrabold">{rank.tierAr} {rank.level}</span></div>
          <span className="text-xs text-mute" dir="ltr">{rank.tier} {rank.level} • {rank.xp} XP</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/40"><div className="h-full btn-primary" style={{ width: `${Math.round(rank.progress * 100)}%` }} /></div>
        <p className="mt-2 text-[11px] text-mute">تكسب نقاطاً من كل حلقة أو فصل تسجّله، و40 نقطة لكل عمل تكمله.</p>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Stat icon={<Tv size={16} />} label="أنمي" value={stats.anime} to="/library" />
        <Stat icon={<BookOpen size={16} />} label="مانجا" value={stats.manga} to="/library" />
        <Stat icon={<Check size={16} />} label="مكتمل" value={stats.completed} />
        <Stat label="حلقة شوهدت" value={stats.episodes} />
        <Stat label="فصل قُرئ" value={stats.chapters} />
        <Stat label="نسبة الإكمال" value={`${stats.rate}%`} />
        <Stat icon={<Heart size={16} />} label="مفضلة" value={favorites.length} to="/favorites" />
        <Stat icon={<Bell size={16} />} label="اشتراك" value={subs.length} to="/notifications" />
      </div>

      {stats.top.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 font-extrabold">تصنيفاتك المفضلة</h3>
          <div className="space-y-1.5">
            {stats.top.map(([g, n]) => (
              <div key={g} className="flex items-center gap-2 text-sm">
                <span className="w-24 shrink-0">{GENRE_LABEL[g] || g}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-panel2"><div className="h-full bg-crimson" style={{ width: `${(n / stats.top[0][1]) * 100}%` }} /></div>
                <span className="w-6 text-mute">{n}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Link to="/settings" className="mt-6 block rounded-xl border border-line bg-panel py-3 text-center text-sm font-bold">الإعدادات</Link>
      {viewer && <ImageViewer src={avatar} title={displayName} onClose={() => setViewer(false)} />}
    </div>
  )
}

function Stat({ icon, label, value, to }) {
  const inner = (
    <div className="rounded-xl border border-line bg-panel p-3 text-center">
      <div className="flex items-center justify-center gap-1 text-lg font-extrabold">{icon}{value}</div>
      <p className="text-[10px] text-mute">{label}</p>
    </div>
  )
  return to ? <Link to={to}>{inner}</Link> : inner
}
