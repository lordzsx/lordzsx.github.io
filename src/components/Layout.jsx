import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, Search, Menu, Home, Zap, BookOpen, CalendarDays, Layers, X, Heart, User, Settings,
  LogOut, Compass, Sparkles, Tv, BookMarked,
} from 'lucide-react'
import { useStore } from '../lib/store'
import { supabase } from '../lib/supabase'
import { Toast } from './ui'
import NotificationsPopup from './NotificationsPopup'

const NAV = [
  { to: '/', label: 'الرئيسية', icon: Home, end: true },
  { to: '/latest', label: 'الأحدث', icon: Zap },
  { to: '/library', label: 'المكتبة', icon: BookOpen },
  { to: '/schedule', label: 'الجدول', icon: CalendarDays },
  { to: '/seasons', label: 'المواسم', icon: Layers },
]

const MENU = [
  { to: '/discover', label: 'استكشاف', icon: Compass },
  { to: '/anime', label: 'الأنمي', icon: Tv },
  { to: '/manga', label: 'المانجا والمانهوا', icon: BookMarked },
  { to: '/favorites', label: 'المفضلة', icon: Heart },
  { to: '/notifications', label: 'الإشعارات', icon: Bell },
  { to: '/profile', label: 'الملف الشخصي', icon: User },
  { to: '/settings', label: 'الإعدادات', icon: Settings },
]

export default function Layout() {
  const [menu, setMenu] = useState(false)
  const [bell, setBell] = useState(false)
  const [nova, setNova] = useState(false)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user } = useStore()

  useEffect(() => { setMenu(false); setBell(false) }, [pathname])

  const logout = async () => { await supabase.auth.signOut(); navigate('/login') }

  return (
    <div className="min-h-screen pb-safe">
      <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-line/60 bg-bg/85 px-3 py-2 backdrop-blur-xl">
        <Link to="/" className="flex items-center gap-2">
          <img src="/logo.jpg" alt="My Zord" className="h-10 w-10 rounded-xl ring-1 ring-crimson/40" />
          <span className="glow-text text-xl font-extrabold tracking-wider" dir="ltr">ZORD</span>
        </Link>
        <div className="flex items-center gap-1.5">
          <button aria-label="بحث" onClick={() => navigate('/discover?focus=1')} className="rounded-xl border border-line bg-panel p-2.5"><Search size={18} /></button>
          <button aria-label="الإشعارات" onClick={() => setBell((b) => !b)} className="relative rounded-xl border border-line bg-panel p-2.5"><Bell size={18} /></button>
          <button onClick={() => setNova(true)} className="flex items-center gap-1.5 rounded-xl border border-nova/40 bg-nova/10 px-3 py-2 text-sm font-bold">
            <Sparkles size={16} className="text-nova" fill="currentColor" /> Nova
          </button>
          <button aria-label="القائمة" onClick={() => setMenu(true)} className="rounded-xl border border-line bg-panel p-2.5"><Menu size={18} /></button>
        </div>
      </header>

      {bell && <NotificationsPopup onClose={() => setBell(false)} />}

      <main className="mx-auto max-w-7xl">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/60 bg-bg/90 backdrop-blur-xl" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold ${isActive ? 'text-crimson' : 'text-mute'}`}>
              {({ isActive }) => (<>
                <Icon size={21} strokeWidth={isActive ? 2.5 : 1.8} className={isActive ? 'drop-shadow-[0_0_6px_rgba(225,29,46,.8)]' : ''} />
                {label}
              </>)}
            </NavLink>
          ))}
        </div>
      </nav>

      {menu && (
        <div className="fixed inset-0 z-[60] bg-black/60" onClick={() => setMenu(false)}>
          <aside className="absolute inset-y-0 right-0 flex w-72 flex-col border-l border-line bg-panel p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <img src="/logo.jpg" alt="" className="h-14 w-14 rounded-2xl" />
              <button onClick={() => setMenu(false)} className="rounded-full bg-panel2 p-2"><X size={18} /></button>
            </div>
            <p className="mb-4 truncate text-xs text-mute" dir="ltr">{user?.email}</p>
            <div className="flex flex-col gap-1">
              {MENU.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold ${isActive ? 'bg-crimson/15 text-crimson' : 'hover:bg-panel2'}`}>
                  <Icon size={18} /> {label}
                </NavLink>
              ))}
            </div>
            <button onClick={logout} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-red-400 hover:bg-panel2">
              <LogOut size={18} /> تسجيل الخروج
            </button>
          </aside>
        </div>
      )}

      {nova && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 sm:items-center" onClick={() => setNova(false)}>
          <div className="w-full max-w-md rounded-t-3xl border border-nova/40 bg-panel p-6 text-center sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <Sparkles size={40} className="mx-auto mb-3 text-nova" fill="currentColor" />
            <h3 className="text-lg font-extrabold">Nova — مساعدك الذكي</h3>
            <p className="mt-2 text-sm leading-7 text-mute">
              Nova قيد البناء. سيعرف مكتبتك ويقترح عليك أعمالاً ويجيب عن أسئلتك بدون حرق للأحداث.
              تشغيله يحتاج ربط مفتاح Gemini أولاً.
            </p>
            <button onClick={() => setNova(false)} className="mt-4 rounded-xl bg-nova px-5 py-2 text-sm font-bold text-white">حسناً</button>
          </div>
        </div>
      )}

      <Toast />
    </div>
  )
}
