import { Link } from 'react-router-dom'
import { Star, X, Download, Share2, RefreshCw } from 'lucide-react'
import { displayTitle, kindOf, score10, KIND_LABEL, FORMAT_LABEL } from '../lib/anilist'
import { useStore, STATUS_DOT } from '../lib/store'

export const detailPath = (m) => `/discover/${m.type === 'ANIME' ? 'anime' : 'manga'}/${m.id}`

export function MediaCard({ m, badge, sub, wide = false }) {
  const { entryFor, isFavorite } = useStore()
  if (!m) return null
  const entry = entryFor(m)
  const s = score10(m)
  const kind = kindOf(m)
  return (
    <Link to={detailPath(m)} className={`group block ${wide ? 'w-full' : ''}`}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-panel2 ring-1 ring-line">
        <img
          src={m.coverImage?.large}
          alt={displayTitle(m)}
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          onContextMenu={(e) => e.preventDefault()}
        />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 to-transparent" />
        {s && (
          <span className="absolute top-1.5 left-1.5 flex items-center gap-0.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
            <Star size={10} fill="currentColor" /> {s}
          </span>
        )}
        <span className={`absolute top-1.5 right-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white ${kind === 'anime' ? 'bg-emerald-600' : kind === 'manhwa' ? 'bg-sky-600' : kind === 'manhua' ? 'bg-amber-600' : 'bg-crimson'}`}>
          {badge || KIND_LABEL[kind]}
        </span>
        {entry && <span className={`absolute bottom-1.5 left-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-black ${STATUS_DOT[entry.status]}`} />}
        {isFavorite(m) && <span className="absolute bottom-1 right-1.5 text-xs">❤️</span>}
      </div>
      <p className="mt-1.5 text-[12px] font-semibold leading-tight line-clamp-2">{displayTitle(m)}</p>
      <p className="text-[10px] text-mute">{sub ?? [FORMAT_LABEL[m.format], m.seasonYear].filter(Boolean).join(' • ')}</p>
    </Link>
  )
}

export function Rail({ title, icon, items, loading, moreTo, renderSub, badgeFor }) {
  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between px-4">
        <h2 className="flex items-center gap-1.5 text-base font-extrabold">{icon}{title}</h2>
        {moreTo && <Link to={moreTo} className="text-xs font-semibold text-ember">عرض الكل ←</Link>}
      </div>
      <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-1">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton aspect-[2/3] w-28 shrink-0 rounded-xl" />)
          : items?.map((m, i) => (
            <div key={m.id + '-' + i} className="w-28 shrink-0 sm:w-32">
              <MediaCard m={m} sub={renderSub?.(m)} badge={badgeFor?.(m)} />
            </div>
          ))}
      </div>
    </section>
  )
}

export function Grid({ children }) {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
      {children}
    </div>
  )
}

export function GridSkeleton({ n = 12 }) {
  return (
    <Grid>
      {Array.from({ length: n }).map((_, i) => <div key={i} className="skeleton aspect-[2/3] rounded-xl" />)}
    </Grid>
  )
}

export function Spinner({ className = '' }) {
  return (
    <div className={`flex justify-center py-16 ${className}`}>
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-line border-t-crimson" />
    </div>
  )
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="mx-4 my-10 rounded-2xl border border-line bg-panel p-6 text-center">
      <p className="mb-3 text-sm text-mute">{message || 'حدث خطأ أثناء تحميل البيانات'}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white">
          <RefreshCw size={14} /> إعادة المحاولة
        </button>
      )}
    </div>
  )
}

export function Empty({ icon, title, hint, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="mb-3 text-4xl">{icon}</div>
      <p className="font-bold">{title}</p>
      {hint && <p className="mt-1 text-sm text-mute">{hint}</p>}
      {action}
    </div>
  )
}

export function Chip({ active, children, onClick, className = '' }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition ${active ? 'border-transparent btn-primary text-white' : 'border-line bg-panel text-mute hover:text-ink'} ${className}`}
    >
      {children}
    </button>
  )
}

export function PageTitle({ children, action }) {
  return (
    <div className="flex items-center justify-between px-4 pt-4 pb-2">
      <h1 className="text-xl font-extrabold">{children}</h1>
      {action}
    </div>
  )
}

export function Toast() {
  const { toast } = useStore()
  if (!toast) return null
  const tone = toast.tone === 'err' ? 'border-red-500/50' : toast.tone === 'warn' ? 'border-amber-500/50' : 'border-crimson/50'
  return (
    <div key={toast.id} className={`fixed bottom-24 left-1/2 z-[80] -translate-x-1/2 rounded-xl border ${tone} bg-panel px-4 py-2.5 text-sm font-semibold shadow-2xl`}>
      {toast.msg}
    </div>
  )
}

export function ImageViewer({ src, title, onClose }) {
  if (!src) return null
  const save = async () => {
    try {
      const blob = await (await fetch(src)).blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = (title || 'image').replace(/[^\w؀-ۿ -]/g, '') + '.jpg'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch { window.open(src, '_blank') }
  }
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title, url: src }) } catch { /* cancelled */ } }
    else { await navigator.clipboard?.writeText(src) }
  }
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-black/95" onClick={onClose}>
      <div className="flex items-center justify-between p-3" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="rounded-full bg-white/10 p-2"><X size={20} /></button>
        <div className="flex gap-2">
          <button onClick={save} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm"><Download size={16} /> حفظ</button>
          <button onClick={share} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm"><Share2 size={16} /> مشاركة</button>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center p-4">
        <img src={src} alt={title} className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
      </div>
    </div>
  )
}

export function Sheet({ open, onClose, title, children }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60" onClick={onClose}>
      <div className="w-full max-w-lg rounded-t-3xl border-t border-line bg-panel p-4 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        {title && <h3 className="mb-3 text-center font-extrabold">{title}</h3>}
        {children}
      </div>
    </div>
  )
}
