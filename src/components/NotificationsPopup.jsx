import { Link } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { useNotifications } from '../lib/useNotifications'
import { displayTitle, timeAgo } from '../lib/anilist'
import { detailPath } from './ui'

export function NotificationList({ compact = false }) {
  const { items, dismiss, clearAll } = useNotifications()
  if (items === null) return <p className="p-6 text-center text-sm text-mute">جارٍ التحميل…</p>
  if (!items.length) {
    return (
      <div className="p-6 text-center text-sm text-mute">
        لا توجد إشعارات.<br />اشترك 🔔 في الأعمال المستمرة لتصلك حلقاتها الجديدة هنا.
      </div>
    )
  }
  return (
    <div>
      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-xs text-mute">{items.length} إشعار</span>
        <button onClick={clearAll} className="text-xs font-bold text-red-400">حذف الكل</button>
      </div>
      <ul className={compact ? 'max-h-[60vh] overflow-y-auto' : ''}>
        {items.map((n) => (
          <li key={n.id} className="flex items-center gap-3 border-t border-line px-3 py-2.5">
            <Link to={detailPath(n.media)} className="flex min-w-0 flex-1 items-center gap-3">
              <img src={n.media.coverImage?.large} alt="" className="h-14 w-10 shrink-0 rounded-md object-cover" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{displayTitle(n.media)}</p>
                <p className="text-xs text-ember">الحلقة {n.episode} — حلقة جديدة متوفرة الآن 🔥</p>
                <p className="text-[10px] text-mute">{timeAgo(n.airingAt)}</p>
              </div>
            </Link>
            <button aria-label="حذف" onClick={() => dismiss(n.id)} className="rounded-lg p-2 text-mute hover:text-red-400"><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function NotificationsPopup({ onClose }) {
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="fixed inset-x-3 top-16 z-50 mx-auto max-w-sm overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl sm:left-auto sm:right-4">
        <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
          <span className="font-extrabold">الإشعارات</span>
          <Link to="/notifications" className="text-xs font-bold text-ember">عرض الكل</Link>
        </div>
        <NotificationList compact />
      </div>
    </>
  )
}
