import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Moon, Sun, Film, Download, Upload, Trash2, KeyRound, LogOut, Info, Play } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useStore } from '../lib/store'
import { PageTitle, Sheet } from '../components/ui'
import IntroSplash from '../components/IntroSplash'

function Row({ icon, title, hint, children, onClick, danger }) {
  const C = onClick ? 'button' : 'div'
  return (
    <C onClick={onClick} className={`flex w-full items-center gap-3 px-4 py-3.5 text-right ${onClick ? 'hover:bg-panel2' : ''}`}>
      <span className={danger ? 'text-orange-400' : 'text-mute'}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-bold ${danger ? 'text-orange-400' : ''}`}>{title}</p>
        {hint && <p className="text-[11px] text-mute">{hint}</p>}
      </div>
      {children}
    </C>
  )
}

function Toggle({ on, onChange }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-crimson' : 'bg-line'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'right-0.5' : 'right-[22px]'}`} />
    </button>
  )
}

function Group({ title, children }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 px-4 text-xs font-extrabold text-mute">{title}</h2>
      <div className="mx-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">{children}</div>
    </section>
  )
}

export default function Settings() {
  const nav = useNavigate()
  const { library, favorites, subs, user, notify, reload } = useStore()
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light'))
  const [intro, setIntro] = useState(() => localStorage.getItem('zord_intro_off') !== '1')
  const [replay, setReplay] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
  const [pw, setPw] = useState('')
  const importRef = useRef(null)

  const setTheme = (v) => {
    setLight(v)
    document.documentElement.classList.toggle('light', v)
    localStorage.setItem('zord_theme', v ? 'light' : 'dark')
  }
  const setIntroOn = (v) => { setIntro(v); localStorage.setItem('zord_intro_off', v ? '0' : '1') }

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ app: 'My Zord', version: 2, exported_at: new Date().toISOString(), library, favorites, subscriptions: subs }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `my-zord-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click()
    notify('تم تصدير نسخة احتياطية')
  }

  const importData = async (f) => {
    if (!f) return
    try {
      const data = JSON.parse(await f.text())
      const rows = (data.library || []).filter((e) => e.anilist_id).map((e) => ({
        user_id: user.id, section: e.section, anilist_id: e.anilist_id, mal_id: e.mal_id || `al-${e.anilist_id}`,
        title: e.title, image_url: e.image_url, status: e.status, score: e.score, genre: e.genre, type: e.type,
        episodes: e.episodes, chapters: e.chapters, progress: e.progress || 0, release_status: e.release_status,
        format: e.format, country: e.country,
      }))
      for (const r of rows) {
        const { data: ex } = await supabase.from('user_library').select('id').eq('anilist_id', r.anilist_id).eq('section', r.section).maybeSingle()
        if (ex) await supabase.from('user_library').update(r).eq('id', ex.id)
        else await supabase.from('user_library').insert(r)
      }
      await reload()
      notify(`تم استيراد ${rows.length} عمل`)
    } catch { notify('الملف غير صالح', 'err') }
  }

  const clearCache = () => {
    Object.keys(sessionStorage).filter((k) => k.startsWith('al:') || k.startsWith('zord_discover')).forEach((k) => sessionStorage.removeItem(k))
    notify('تم مسح ذاكرة التخزين المؤقت')
  }

  const changePw = async () => {
    if (pw.length < 6) return notify('كلمة المرور يجب أن تكون 6 أحرف على الأقل', 'warn')
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) return notify(error.message, 'err')
    setPw(''); setPwOpen(false); notify('تم تغيير كلمة المرور')
  }

  const logout = async () => { await supabase.auth.signOut(); nav('/login') }

  return (
    <div className="pb-8">
      <PageTitle>الإعدادات</PageTitle>

      <Group title="المظهر">
        <Row icon={light ? <Sun size={18} /> : <Moon size={18} />} title="الوضع الفاتح" hint="يغيّر الخلفية فوراً">
          <Toggle on={light} onChange={setTheme} />
        </Row>
      </Group>

      <Group title="الافتتاحية">
        <Row icon={<Film size={18} />} title="تشغيل فيديو الافتتاحية" hint="يظهر مرة واحدة عند فتح التطبيق">
          <Toggle on={intro} onChange={setIntroOn} />
        </Row>
        <Row icon={<Play size={18} />} title="شاهد الافتتاحية الآن" onClick={() => setReplay(true)} />
      </Group>

      <Group title="الأمان والخصوصية">
        <Row icon={<KeyRound size={18} />} title="تغيير كلمة المرور" onClick={() => setPwOpen(true)} />
      </Group>

      <Group title="متقدم — إدارة البيانات">
        <Row icon={<Download size={18} />} title="تصدير البيانات" hint="نسخة احتياطية من مكتبتك ومفضلاتك" onClick={exportData} />
        <Row icon={<Upload size={18} />} title="استيراد البيانات" hint="من ملف نسخة احتياطية" onClick={() => importRef.current?.click()} />
        <Row icon={<Trash2 size={18} />} title="مسح ذاكرة التخزين المؤقت" hint="لا يحذف مكتبتك" onClick={clearCache} danger />
        <input ref={importRef} type="file" accept="application/json" hidden onChange={(e) => importData(e.target.files?.[0])} />
      </Group>

      <Group title="الحساب">
        <Row icon={<LogOut size={18} />} title="تسجيل الخروج" onClick={logout} />
      </Group>

      <Group title="حول">
        <Row icon={<Info size={18} />} title="My Zord 2.0" hint="البيانات من AniList • الحسابات والمكتبة على Supabase" />
      </Group>

      <Sheet open={pwOpen} onClose={() => setPwOpen(false)} title="تغيير كلمة المرور">
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="كلمة المرور الجديدة" dir="ltr"
          className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm outline-none focus:border-crimson" />
        <button onClick={changePw} className="btn-primary mt-3 w-full rounded-xl py-3 font-extrabold text-white">حفظ</button>
      </Sheet>

      {replay && <IntroSplash onDone={() => setReplay(false)} />}
    </div>
  )
}
