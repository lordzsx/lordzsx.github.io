import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from '../lib/supabase'

const ERRORS = {
  'Invalid login credentials': 'البريد أو كلمة المرور غير صحيحة',
  'User already registered': 'هذا البريد مسجّل مسبقاً',
  'Email not confirmed': 'لم يتم تأكيد البريد بعد — افتح رسالة التفعيل',
  'Password should be at least 6 characters.': 'كلمة المرور يجب أن تكون 6 أحرف على الأقل',
}
const ar = (m) => ERRORS[m] || m

function Shell({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,rgba(225,29,46,.18),transparent_60%)] px-5 py-10">
      <div className="w-full max-w-sm">
        <img src="/logo.jpg" alt="My Zord" className="mx-auto mb-5 h-28 w-28 rounded-3xl shadow-[0_0_40px_rgba(225,29,46,.35)]" />
        <div className="rounded-3xl border border-line bg-panel p-6">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          <p className="mb-5 mt-1 text-sm text-mute">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}

function Field({ type = 'text', ...p }) {
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  return (
    <div className="relative">
      <input
        {...p}
        type={isPw && show ? 'text' : type}
        className={`w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm outline-none transition focus:border-crimson ${isPw ? "pl-11" : ""}`}
      />
      {isPw && (
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute">
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      )}
    </div>
  )
}

function Msg({ err, ok }) {
  if (err) return <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{err}</p>
  if (ok) return <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">{ok}</p>
  return null
}

export function Login() {
  const nav = useNavigate()
  const loc = useLocation()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw })
    setBusy(false)
    if (error) return setErr(ar(error.message))
    nav(loc.state?.from || '/', { replace: true })
  }
  return (
    <Shell title="مرحباً بعودتك" subtitle="سجّل الدخول إلى مكتبتك">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field type="email" placeholder="البريد الإلكتروني" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" autoComplete="email" />
        <Field type="password" placeholder="كلمة المرور" value={pw} onChange={(e) => setPw(e.target.value)} required dir="ltr" autoComplete="current-password" />
        <Link to="/forgot-password" className="text-xs font-semibold text-ember">نسيت كلمة المرور؟</Link>
        <Msg err={err} />
        <button type="submit" disabled={busy} className="btn-primary rounded-xl py-3 font-extrabold text-white disabled:opacity-60">{busy ? 'جارٍ الدخول…' : 'دخول'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-mute">ليس لديك حساب؟ <Link to="/register" className="font-bold text-ember">أنشئ حساباً</Link></p>
    </Shell>
  )
}

export function Register() {
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(''); setOk('')
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password: pw,
      options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin + '/' },
    })
    setBusy(false)
    if (error) return setErr(ar(error.message))
    if (data.session) nav('/', { replace: true })
    else setOk('تم إنشاء الحساب. افتح رسالة التفعيل في بريدك ثم سجّل الدخول.')
  }
  return (
    <Shell title="إنشاء حساب" subtitle="ابدأ مكتبتك الخاصة في My Zord">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field placeholder="الاسم" value={name} onChange={(e) => setName(e.target.value)} required />
        <Field type="email" placeholder="البريد الإلكتروني" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" autoComplete="email" />
        <Field type="password" placeholder="كلمة المرور (6 أحرف على الأقل)" minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} required dir="ltr" autoComplete="new-password" />
        <Msg err={err} ok={ok} />
        <button type="submit" disabled={busy} className="btn-primary rounded-xl py-3 font-extrabold text-white disabled:opacity-60">{busy ? 'جارٍ الإنشاء…' : 'إنشاء الحساب'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-mute">لديك حساب؟ <Link to="/login" className="font-bold text-ember">سجّل الدخول</Link></p>
    </Shell>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setOk('')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + '/reset-password' })
    if (error) setErr(ar(error.message))
    else setOk('أرسلنا رابط إعادة التعيين إلى بريدك.')
  }
  return (
    <Shell title="نسيت كلمة المرور" subtitle="أدخل بريدك وسنرسل لك رابطاً لتعيين كلمة جديدة">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field type="email" placeholder="البريد الإلكتروني" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" />
        <Msg err={err} ok={ok} />
        <button type="submit" className="btn-primary rounded-xl py-3 font-extrabold text-white">إرسال الرابط</button>
      </form>
      <p className="mt-5 text-center text-sm"><Link to="/login" className="font-bold text-ember">العودة لتسجيل الدخول</Link></p>
    </Shell>
  )
}

export function ResetPassword() {
  const nav = useNavigate()
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const submit = async (e) => {
    e.preventDefault(); setErr('')
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) return setErr(ar(error.message))
    nav('/', { replace: true })
  }
  return (
    <Shell title="كلمة مرور جديدة" subtitle="اختر كلمة مرور جديدة لحسابك">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field type="password" placeholder="كلمة المرور الجديدة" minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} required dir="ltr" />
        <Msg err={err} />
        <button type="submit" className="btn-primary rounded-xl py-3 font-extrabold text-white">حفظ</button>
      </form>
    </Shell>
  )
}
