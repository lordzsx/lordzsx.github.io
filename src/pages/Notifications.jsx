import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { NotificationList } from '../components/NotificationsPopup'
import { PageTitle } from '../components/ui'

export default function Notifications() {
  const { subs } = useStore()
  return (
    <div>
      <PageTitle>الإشعارات</PageTitle>
      <div className="mx-4 overflow-hidden rounded-2xl border border-line bg-panel">
        <NotificationList />
      </div>
      <h2 className="mt-6 px-4 font-extrabold">اشتراكاتك ({subs.length})</h2>
      <div className="no-scrollbar mt-2 flex gap-3 overflow-x-auto px-4 pb-2">
        {subs.length === 0 && <p className="text-sm text-mute">لا توجد اشتراكات. اضغط 🔔 في صفحة أي عمل مستمر.</p>}
        {subs.map((s) => (
          <Link key={s.id} to={`/discover/${s.media_type}/${s.anilist_id}`} className="w-20 shrink-0">
            <img src={s.image_url} alt="" className="aspect-[2/3] w-full rounded-lg object-cover ring-1 ring-amber-400/50" />
            <p className="mt-1 text-[10px] leading-tight line-clamp-2" dir="auto">{s.title}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
