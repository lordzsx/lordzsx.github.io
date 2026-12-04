import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowRight, Heart, Bell, BellOff, Share2, Plus, Check, Star, Clock, Minus, ExternalLink, Play, Lock,
} from 'lucide-react'
import {
  getMedia, displayTitle, kindOf, score10, cleanDescription, formatCountdown,
  KIND_LABEL, FORMAT_LABEL, STATUS_LABEL, STATUS_COLOR, SEASON_LABEL, GENRE_LABEL, RELATION_LABEL, FORMAT_ORDER,
} from '../lib/anilist'
import { useAsync } from '../lib/useAsync'
import { useStore, STATUSES, statusLabel, STATUS_DOT } from '../lib/store'
import { Grid, MediaCard, Spinner, ErrorBox, ImageViewer, Sheet } from '../components/ui'

const fmtDate = (d) => (d?.year ? [d.day, d.month, d.year].filter(Boolean).join('/') : '—')

export default function Detail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: m, error, loading, retry } = useAsync(() => getMedia(id), [id])
  const [tab, setTab] = useState('overview')
  const [viewer, setViewer] = useState(null)
  const [sheet, setSheet] = useState(false)
  const [more, setMore] = useState(false)
  const store = useStore()

  const related = useMemo(() => {
    if (!m) return []
    return (m.relations?.edges || [])
      .filter((e) => e.node && e.node.type === m.type && !e.node.isAdult)
      .sort((a, b) => FORMAT_ORDER.indexOf(a.node.format) - FORMAT_ORDER.indexOf(b.node.format)
        || (a.node.startDate?.year || 9999) - (b.node.startDate?.year || 9999))
  }, [m])

  if (loading) return <Spinner className="min-h-[70vh] items-center" />
  if (error || !m) return <ErrorBox message="تعذّر تحميل بيانات العمل" onRetry={retry} />

  const title = displayTitle(m)
  const kind = kindOf(m)
  const isAnime = m.type === 'ANIME'
  const section = isAnime ? 'anime' : 'manga'
  const entry = store.entryFor(m)
  const fav = store.isFavorite(m)
  const subbed = store.isSubscribed(m)
  const subAllowed = m.status === 'RELEASING' || m.status === 'NOT_YET_RELEASED'
  const total = isAnime ? m.episodes : m.chapters
  const desc = cleanDescription(m.description)
  const streaming = (m.externalLinks || []).filter((l) => l.type === 'STREAMING')
  const altTitles = [...new Set([m.title.romaji, m.title.english, m.title.native, ...(m.synonyms || [])].filter((t) => t && t !== title))]
  const characters = m.characters?.edges || []
  const main = characters.filter((c) => c.role === 'MAIN')
  const support = characters.filter((c) => c.role !== 'MAIN')
  const recs = (m.recommendations?.nodes || []).map((n) => n.mediaRecommendation).filter((x) => x && !x.isAdult)

  const share = async () => {
    const url = `${window.location.origin}/discover/${section}/${m.id}`
    if (navigator.share) { try { await navigator.share({ title, url }) } catch { /* cancelled */ } }
    else { await navigator.clipboard?.writeText(url); store.notify('تم نسخ الرابط') }
  }

  const TABS = [
    ['overview', 'نظرة عامة'],
    ['characters', `الشخصيات${characters.length ? ` (${characters.length})` : ''}`],
    ['related', `أعمال مرتبطة${related.length ? ` (${related.length})` : ''}`],
    ['recs', 'توصيات'],
  ]

  return (
    <div className="pb-6">
      {/* banner */}
      <div className="relative h-56 sm:h-72">
        <img src={m.bannerImage || m.coverImage?.extraLarge} alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-black/20" />
        <button onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} aria-label="رجوع" className="absolute top-3 right-3 rounded-full bg-black/60 p-2 backdrop-blur"><ArrowRight size={20} /></button>
        <button onClick={share} aria-label="مشاركة" className="absolute top-3 left-3 rounded-full bg-black/60 p-2 backdrop-blur"><Share2 size={18} /></button>
      </div>

      {/* header */}
      <div className="relative -mt-28 flex gap-4 px-4">
        <button onClick={() => setViewer({ src: m.coverImage?.extraLarge, title })} className="shrink-0">
          <img src={m.coverImage?.extraLarge || m.coverImage?.large} alt={title} className="h-48 w-32 rounded-xl object-cover shadow-2xl ring-2 ring-line sm:h-60 sm:w-40" />
        </button>
        <div className="flex min-w-0 flex-col justify-end pb-1">
          <div className="mb-1 flex flex-wrap gap-1.5">
            <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold text-white ${kind === 'anime' ? 'bg-emerald-600' : kind === 'manhwa' ? 'bg-sky-600' : kind === 'manhua' ? 'bg-amber-600' : 'bg-crimson'}`}>{KIND_LABEL[kind]}</span>
            {m.format && m.format !== 'MANGA' && <span className="rounded-md border border-line bg-panel px-2 py-0.5 text-[10px] font-bold">{FORMAT_LABEL[m.format]}</span>}
            <span className={`rounded-md border border-line bg-panel px-2 py-0.5 text-[10px] font-bold ${STATUS_COLOR[m.status]}`}>{STATUS_LABEL[m.status]}</span>
          </div>
          <h1 className="text-xl font-extrabold leading-snug sm:text-2xl" dir="auto">{title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mute">
            {score10(m) && <span className="flex items-center gap-1 font-bold text-amber-300"><Star size={13} fill="currentColor" />{score10(m)}</span>}
            {m.idMal && <a href={`https://myanimelist.net/${isAnime ? 'anime' : 'manga'}/${m.idMal}`} target="_blank" rel="noreferrer" className="underline decoration-dotted">MAL</a>}
            {m.season && <span>{SEASON_LABEL[m.season]} {m.seasonYear}</span>}
            {!m.season && m.startDate?.year && <span>{m.startDate.year}</span>}
            {total ? <span>{total} {isAnime ? 'حلقة' : 'فصل'}</span> : null}
          </div>
        </div>
      </div>

      {altTitles.length > 0 && (
        <p className="mt-3 px-4 text-[11px] leading-5 text-mute" dir="auto">{altTitles.slice(0, 4).join(' • ')}</p>
      )}

      {m.nextAiringEpisode && (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm">
          <Clock size={16} className="text-emerald-400" />
          الحلقة <b>{m.nextAiringEpisode.episode}</b> بعد <b>{formatCountdown(m.nextAiringEpisode.timeUntilAiring)}</b>
        </div>
      )}

      {/* actions */}
      <div className="mt-4 grid grid-cols-[1fr_auto_auto_auto] gap-2 px-4">
        <button onClick={() => setSheet(true)} className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold ${entry ? 'border border-line bg-panel' : 'btn-primary text-white'}`}>
          {entry ? (<><span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[entry.status]}`} />{statusLabel(entry.status, section)}</>) : (<><Plus size={18} /> أضف للمكتبة</>)}
        </button>
        <button onClick={() => store.toggleFavorite(m)} aria-label="المفضلة" className={`rounded-xl border px-3.5 ${fav ? 'border-crimson bg-crimson/15 text-crimson' : 'border-line bg-panel'}`}>
          <Heart size={20} fill={fav ? 'currentColor' : 'none'} />
        </button>
        <button onClick={() => store.toggleSubscribe(m)} aria-label="الاشتراك" title={subAllowed ? 'اشتراك' : 'الاشتراك مغلق لأن العمل غير مستمر'}
          className={`relative rounded-xl border px-3.5 ${subbed ? 'border-amber-400 bg-amber-400/15 text-amber-300' : 'border-line bg-panel'} ${!subAllowed && !subbed ? 'opacity-50' : ''}`}>
          {subbed ? <Bell size={20} fill="currentColor" /> : <BellOff size={20} />}
          {!subAllowed && !subbed && <Lock size={10} className="absolute top-1 left-1" />}
        </button>
        <button onClick={share} aria-label="مشاركة" className="rounded-xl border border-line bg-panel px-3.5"><Share2 size={20} /></button>
      </div>

      {/* progress */}
      {entry && (
        <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-line bg-panel px-3 py-2.5">
          <span className="text-sm text-mute">{isAnime ? 'الحلقات المشاهدة' : 'الفصول المقروءة'}</span>
          <div className="flex items-center gap-3">
            <button aria-label="إنقاص" onClick={() => store.setProgress(entry, Math.max(0, (entry.progress || 0) - 1))} className="rounded-lg bg-panel2 p-1.5"><Minus size={16} /></button>
            <span className="min-w-14 text-center font-extrabold">{entry.progress || 0}{total ? ` / ${total}` : ''}</span>
            <button aria-label="زيادة" onClick={async () => {
              const p = (entry.progress || 0) + 1
              if (total && p > total) return
              await store.setProgress(entry, p)
              if (total && p === total && entry.status !== 'completed') store.setStatus(m, 'completed')
            }} className="rounded-lg bg-crimson p-1.5 text-white"><Plus size={16} /></button>
          </div>
        </div>
      )}

      {/* tabs */}
      <div className="no-scrollbar sticky top-[57px] z-30 mt-5 flex gap-1 overflow-x-auto border-b border-line bg-bg/95 px-4 backdrop-blur">
        {TABS.map(([k, v]) => (
          <button key={k} onClick={() => setTab(k)} className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-bold ${tab === k ? 'border-crimson text-ink' : 'border-transparent text-mute'}`}>{v}</button>
        ))}
      </div>

      <div className="px-4 pt-4">
        {tab === 'overview' && (
          <div className="space-y-5">
            {desc && (
              <section>
                <h3 className="mb-2 font-extrabold">القصة</h3>
                <p className={`whitespace-pre-line text-sm leading-7 text-ink/85 ${more ? '' : 'line-clamp-3'}`} dir="auto">{desc}</p>
                {desc.length > 220 && <button onClick={() => setMore((x) => !x)} className="mt-1 text-xs font-bold text-ember">{more ? 'عرض أقل' : 'اقرأ المزيد'}</button>}
              </section>
            )}

            {m.genres?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {m.genres.map((g) => <Link key={g} to="/discover" onClick={() => {
                  try { sessionStorage.setItem('zord_discover_all_f', JSON.stringify({ genre: g, format: '', status: '', sort: 'POPULARITY_DESC', year: '' })); sessionStorage.removeItem('zord_discover_all_items'); sessionStorage.setItem('zord_discover_all_kind', JSON.stringify(kind)) } catch { /* ignore */ }
                }} className="rounded-full border border-line bg-panel px-3 py-1 text-xs font-semibold">{GENRE_LABEL[g] || g}</Link>)}
              </div>
            )}

            <section className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Info k="النوع" v={FORMAT_LABEL[m.format] || '—'} />
              <Info k="الحالة" v={STATUS_LABEL[m.status] || '—'} />
              {isAnime ? <Info k="الحلقات" v={m.episodes ?? (m.nextAiringEpisode ? `${m.nextAiringEpisode.episode - 1} حتى الآن` : '—')} /> : <Info k="الفصول" v={m.chapters ?? '—'} />}
              {isAnime ? <Info k="مدة الحلقة" v={m.duration ? `${m.duration} دقيقة` : '—'} /> : <Info k="المجلدات" v={m.volumes ?? '—'} />}
              <Info k="البداية" v={fmtDate(m.startDate)} />
              <Info k="النهاية" v={fmtDate(m.endDate)} />
              {isAnime && <Info k="الاستوديو" v={m.studios?.nodes?.map((s) => s.name).join('، ') || '—'} />}
              <Info k="التقييم" v={score10(m) ? `${score10(m)} / 10` : '—'} />
              <Info k="الشعبية" v={m.popularity?.toLocaleString('ar') || '—'} />
            </section>

            {m.trailer?.site === 'youtube' && (
              <section>
                <h3 className="mb-2 font-extrabold">العرض الدعائي</h3>
                <div className="aspect-video overflow-hidden rounded-xl border border-line">
                  <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${m.trailer.id}`} title="trailer" allowFullScreen loading="lazy" />
                </div>
              </section>
            )}

            <section>
              <h3 className="mb-2 font-extrabold">{isAnime ? 'أين تشاهده' : 'أين تقرأه'}</h3>
              {streaming.length ? (
                <div className="flex flex-wrap gap-2">
                  {streaming.map((l) => (
                    <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-sm font-bold">
                      {l.icon ? <img src={l.icon} alt="" className="h-4 w-4" style={{ background: l.color || 'transparent' }} /> : <Play size={14} />}
                      {l.site}{l.language ? <span className="text-[10px] text-mute">({l.language})</span> : null}
                      <ExternalLink size={12} className="text-mute" />
                    </a>
                  ))}
                </div>
              ) : <p className="text-sm text-mute">لا توجد منصات رسمية مسجّلة لهذا العمل بعد.</p>}
            </section>

            {m.tags?.filter((t) => !t.isMediaSpoiler).length > 0 && (
              <section>
                <h3 className="mb-2 font-extrabold">وسوم</h3>
                <div className="flex flex-wrap gap-1.5">
                  {m.tags.filter((t) => !t.isMediaSpoiler).slice(0, 12).map((t) => <span key={t.name} className="rounded-md bg-panel2 px-2 py-1 text-[11px]">{t.name} <span className="text-mute">{t.rank}%</span></span>)}
                </div>
              </section>
            )}
          </div>
        )}

        {tab === 'characters' && (
          characters.length === 0 ? <p className="py-10 text-center text-sm text-mute">لا توجد شخصيات مسجّلة.</p> : (
            <div className="space-y-5">
              {main.length > 0 && <CharGroup title="الشخصيات الرئيسية" tone="main" list={main} />}
              {support.length > 0 && <CharGroup title="الشخصيات الثانوية" tone="side" list={support} />}
            </div>
          )
        )}

        {tab === 'related' && (
          related.length === 0 ? <p className="py-10 text-center text-sm text-mute">لا توجد أعمال مرتبطة من نفس النوع.</p> : (
            <Grid>{related.map((e) => <MediaCard key={e.node.id} m={e.node} sub={RELATION_LABEL[e.relationType] || e.relationType} />)}</Grid>
          )
        )}

        {tab === 'recs' && (
          recs.length === 0 ? <p className="py-10 text-center text-sm text-mute">لا توجد توصيات بعد.</p> : (
            <Grid>{recs.map((r) => <MediaCard key={r.id} m={r} />)}</Grid>
          )
        )}
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title="حالة العمل في مكتبتك">
        <div className="grid gap-2">
          {STATUSES.map((s) => {
            const locked = m.status === 'NOT_YET_RELEASED' && (s === 'current' || s === 'completed')
            return (
              <button key={s} disabled={locked} onClick={async () => { setSheet(false); await store.setStatus(m, s) }}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-bold disabled:opacity-40 ${entry?.status === s ? 'border-crimson bg-crimson/10' : 'border-line bg-panel2'}`}>
                <span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s]}`} />{statusLabel(s, section)}</span>
                {entry?.status === s ? <Check size={16} className="text-crimson" /> : locked ? <Lock size={14} /> : null}
              </button>
            )
          })}
          {m.status === 'NOT_YET_RELEASED' && <p className="text-center text-[11px] text-mute">العمل لم يبدأ بعد، لذلك لا يمكن وضعه في «{statusLabel('current', section)}».</p>}
          {entry && <button onClick={async () => { setSheet(false); await store.removeEntry(entry) }} className="mt-1 rounded-xl py-3 text-sm font-bold text-red-400">إزالة من المكتبة</button>}
        </div>
      </Sheet>

      {viewer && <ImageViewer src={viewer.src} title={viewer.title} onClose={() => setViewer(null)} />}
    </div>
  )
}

function Info({ k, v }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-3 py-2">
      <p className="text-[10px] text-mute">{k}</p>
      <p className="truncate text-sm font-bold" dir="auto">{v}</p>
    </div>
  )
}

function CharGroup({ title, tone, list }) {
  return (
    <section>
      <h3 className={`mb-2 flex items-center gap-2 font-extrabold ${tone === 'main' ? 'text-crimson' : 'text-mute'}`}>
        <span className={`h-2 w-2 rounded-full ${tone === 'main' ? 'bg-crimson' : 'bg-zinc-500'}`} />{title}
      </h3>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
        {list.map((c) => (
          <Link key={c.node.id} to={`/character/${c.node.id}`} className="text-center">
            <img src={c.node.image?.large} alt={c.node.name.full} loading="lazy"
              className={`aspect-[3/4] w-full rounded-xl object-cover ring-2 ${tone === 'main' ? 'ring-crimson' : 'ring-zinc-600'}`} />
            <p className="mt-1 text-[11px] font-bold leading-tight line-clamp-2">{c.node.name.full}</p>
            {c.voiceActors?.[0] && <p className="text-[9px] text-mute line-clamp-1">{c.voiceActors[0].name.full}</p>}
          </Link>
        ))}
      </div>
    </section>
  )
}
