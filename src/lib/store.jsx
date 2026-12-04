import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { displayTitle, kindOf } from './anilist'

// One context for the signed-in user and everything they own:
// library entries, favorites and notification subscriptions.

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)

export const STATUSES = ['current', 'planning', 'completed', 'paused', 'dropped']

export function statusLabel(status, section) {
  const manga = section === 'manga'
  return {
    current: manga ? 'يقرأ حالياً' : 'يشاهد حالياً',
    planning: manga ? 'قراءة لاحقاً' : 'مشاهدة لاحقاً',
    completed: 'مكتمل',
    paused: 'معلّق',
    dropped: 'متروك',
  }[status] || status
}

export const STATUS_DOT = {
  current: 'bg-emerald-500', planning: 'bg-sky-500', completed: 'bg-violet-500',
  paused: 'bg-amber-500', dropped: 'bg-red-600',
}

const sectionOf = (m) => (m.type === 'ANIME' ? 'anime' : 'manga')

// Rebuilds a minimal AniList-shaped object from a saved library row, so the
// same actions (status, favorite, subscribe) work from the library page.
export function mediaFromEntry(e) {
  return {
    id: e.anilist_id,
    idMal: /^\d+$/.test(e.mal_id || '') ? Number(e.mal_id) : null,
    type: e.section === 'anime' ? 'ANIME' : 'MANGA',
    format: e.format,
    status: e.release_status,
    countryOfOrigin: e.country,
    title: { english: e.title, romaji: e.title },
    coverImage: { large: e.image_url, extraLarge: e.image_url },
    episodes: e.episodes, chapters: e.chapters,
    averageScore: e.score ? Math.round(e.score * 10) : null,
    genres: e.genre ? e.genre.split(', ') : [],
  }
}

export function StoreProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = still loading
  const [profile, setProfile] = useState(null)
  const [library, setLibrary] = useState([])
  const [favorites, setFavorites] = useState([])
  const [subs, setSubs] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [toast, setToast] = useState(null)

  const notify = useCallback((msg, tone = 'ok') => {
    setToast({ msg, tone, id: Date.now() })
    setTimeout(() => setToast((t) => (t && Date.now() - t.id > 2400 ? null : t)), 2600)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const user = session?.user ?? null

  const reload = useCallback(async () => {
    if (!user) { setLibrary([]); setFavorites([]); setSubs([]); setProfile(null); setLoaded(false); return }
    const [lib, fav, sb, prof] = await Promise.all([
      supabase.from('user_library').select('*').order('updated_date', { ascending: false }),
      supabase.from('user_favorites').select('*').order('created_date', { ascending: false }),
      supabase.from('user_subscriptions').select('*'),
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    ])
    setLibrary(lib.data || [])
    setFavorites(fav.data || [])
    setSubs(sb.data || [])
    setProfile(prof.data || null)
    setLoaded(true)
  }, [user])

  useEffect(() => { reload() }, [reload])

  const entryFor = useCallback(
    (m) => library.find((e) => e.anilist_id === m.id && e.section === sectionOf(m)),
    [library]
  )
  const isFavorite = useCallback(
    (m) => favorites.some((f) => f.anilist_id === m.id && f.type === sectionOf(m)),
    [favorites]
  )
  const isSubscribed = useCallback(
    (m) => subs.some((s) => s.anilist_id === m.id && s.media_type === sectionOf(m)),
    [subs]
  )

  const setStatus = useCallback(async (m, status) => {
    const section = sectionOf(m)
    const existing = library.find((e) => e.anilist_id === m.id && e.section === section)
    if (m.status === 'NOT_YET_RELEASED' && status === 'current') {
      notify('العمل لم يبدأ بعد — أُضيف إلى ' + statusLabel('planning', section), 'warn')
      status = 'planning'
    }
    const total = section === 'anime' ? m.episodes : m.chapters
    const row = {
      user_id: user.id,
      section,
      anilist_id: m.id,
      mal_id: String(m.idMal || `al-${m.id}`),
      title: displayTitle(m),
      image_url: m.coverImage?.extraLarge || m.coverImage?.large,
      status,
      previous_status: existing?.status ?? null,
      score: m.averageScore ? m.averageScore / 10 : null,
      genre: (m.genres || []).join(', '),
      type: kindOf(m),
      episodes: m.episodes ?? null,
      chapters: m.chapters ?? null,
      progress: status === 'completed' && total ? total : existing?.progress ?? 0,
      release_status: m.status ?? existing?.release_status ?? null,
      format: m.format ?? existing?.format ?? null,
      country: m.countryOfOrigin ?? existing?.country ?? null,
      updated_date: new Date().toISOString(),
    }
    let res
    if (existing) res = await supabase.from('user_library').update(row).eq('id', existing.id).select().single()
    else res = await supabase.from('user_library').insert(row).select().single()
    if (res.error) { notify('تعذّر الحفظ: ' + res.error.message, 'err'); return }
    setLibrary((l) => [res.data, ...l.filter((e) => e.id !== res.data.id)])
    // releasing works get the subscription switched on automatically
    if (!existing && m.status === 'RELEASING' && !subs.some((s) => s.anilist_id === m.id && s.media_type === section)) {
      await toggleSubscribeRaw(m, true)
    }
    notify(`تمت الإضافة: ${statusLabel(status, section)}`)
  }, [library, subs, user, notify]) // eslint-disable-line react-hooks/exhaustive-deps

  const setProgress = useCallback(async (entry, progress) => {
    const res = await supabase.from('user_library')
      .update({ progress, updated_date: new Date().toISOString() }).eq('id', entry.id).select().single()
    if (!res.error) setLibrary((l) => l.map((e) => (e.id === entry.id ? res.data : e)))
  }, [])

  const removeEntry = useCallback(async (entry) => {
    const { error } = await supabase.from('user_library').delete().eq('id', entry.id)
    if (error) return notify('تعذّر الحذف', 'err')
    setLibrary((l) => l.filter((e) => e.id !== entry.id))
    notify('أُزيل من المكتبة')
  }, [notify])

  const toggleFavorite = useCallback(async (m) => {
    const section = sectionOf(m)
    const f = favorites.find((x) => x.anilist_id === m.id && x.type === section)
    if (f) {
      await supabase.from('user_favorites').delete().eq('id', f.id)
      setFavorites((l) => l.filter((x) => x.id !== f.id))
      notify('أُزيل من المفضلة')
    } else {
      const res = await supabase.from('user_favorites').insert({
        user_id: user.id, anilist_id: m.id, original_id: String(m.id), type: section,
        title: displayTitle(m), image_url: m.coverImage?.extraLarge || m.coverImage?.large,
        score: m.averageScore ? m.averageScore / 10 : null,
      }).select().single()
      if (res.error) return notify('تعذّر الحفظ', 'err')
      setFavorites((l) => [res.data, ...l])
      notify('أُضيف إلى المفضلة ❤')
    }
  }, [favorites, user, notify])

  async function toggleSubscribeRaw(m, on) {
    const section = sectionOf(m)
    if (on) {
      const res = await supabase.from('user_subscriptions').insert({
        user_id: user.id, anilist_id: m.id, media_type: section,
        title: displayTitle(m), image_url: m.coverImage?.large,
      }).select().single()
      if (!res.error) setSubs((l) => [...l, res.data])
    } else {
      await supabase.from('user_subscriptions').delete()
        .eq('anilist_id', m.id).eq('media_type', section)
      setSubs((l) => l.filter((s) => !(s.anilist_id === m.id && s.media_type === section)))
    }
  }

  const toggleSubscribe = useCallback(async (m) => {
    const allowed = m.status === 'RELEASING' || m.status === 'NOT_YET_RELEASED'
    const on = !subs.some((s) => s.anilist_id === m.id && s.media_type === sectionOf(m))
    if (on && !allowed) return notify('الاشتراك متاح فقط للأعمال المستمرة أو القادمة', 'warn')
    await toggleSubscribeRaw(m, on)
    notify(on ? 'تم الاشتراك 🔔' : 'أُلغي الاشتراك')
  }, [subs, notify]) // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(() => ({
    session, user, profile, setProfile, library, favorites, subs, loaded, reload,
    entryFor, isFavorite, isSubscribed, setStatus, setProgress, removeEntry,
    toggleFavorite, toggleSubscribe, notify, toast,
  }), [session, user, profile, library, favorites, subs, loaded, reload, entryFor, isFavorite,
    isSubscribed, setStatus, setProgress, removeEntry, toggleFavorite, toggleSubscribe, notify, toast])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// Rank system: Bronze → Eternal, levels I–V, driven by completed works + progress.
const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Legend', 'Eternal']
const TIER_AR = { Bronze: 'برونزي', Silver: 'فضي', Gold: 'ذهبي', Platinum: 'بلاتيني', Diamond: 'ماسي', Master: 'أستاذ', Legend: 'أسطوري', Eternal: 'خالد' }
export function rankFor(library) {
  const xp = library.reduce((a, e) => a + (e.status === 'completed' ? 40 : 0) + (e.progress || 0) * 2, 0)
  const per = 120
  const step = Math.floor(xp / per)
  const tierIdx = Math.min(Math.floor(step / 5), TIERS.length - 1)
  const level = tierIdx === TIERS.length - 1 ? 5 : (step % 5) + 1
  const roman = ['I', 'II', 'III', 'IV', 'V'][level - 1]
  const into = tierIdx === TIERS.length - 1 && step >= TIERS.length * 5 ? 1 : (xp % per) / per
  return { tier: TIERS[tierIdx], tierAr: TIER_AR[TIERS[tierIdx]], level: roman, xp, progress: into }
}
