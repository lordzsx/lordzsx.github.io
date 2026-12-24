import { useEffect, useRef, useState } from 'react';
import { base44, isAuthProviderEnabled } from '@/api/base44Client';
import CaptchaField, { captchaConfigured } from '@/components/CaptchaField';
import GoogleIcon from '@/components/GoogleIcon';
import { useLang } from '@/lib/i18n';
import { field, plain, solid, useText } from '@/components/social/ui';
import Mark from './Mark';
import brand from './brand.json';

const strong = (p) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

/** Sign in or sign up. One account opens both this site and My Zord. */
export default function SignIn() {
  const L = useText();
  const { t, setLang } = useLang();
  const [mode, setMode] = useState('in'); // in, up, code, forgot
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  const captcha = useRef(null);
  useEffect(() => { let live = true; isAuthProviderEnabled('google').then((v) => live && setGoogle(!!v)); return () => { live = false; }; }, []);
  const turn = (next) => { setMode(next); setError(''); setNote(''); };
  const enter = () => window.location.reload(); // the session is saved; start inside
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError(''); setNote('');
    if (mode === 'up' && !strong(password)) { setError(t('register.passwordWeak')); return; }
    setBusy(true);
    try {
      let token = '';
      if (captchaConfigured && mode !== 'code') { token = await captcha.current?.execute(); if (!token) throw new Error(t('login.captchaPending')); }
      if (mode === 'in') { await base44.auth.loginViaEmailPassword(email, password, token); enter(); }
      else if (mode === 'up') { const r = await base44.auth.register({ email, password, captchaToken: token }); if (r.access_token) enter(); else turn('code'); }
      else if (mode === 'code') { await base44.auth.verifyOtp({ email, otpCode: code.trim() }); enter(); }
      else { await base44.auth.resetPasswordRequest(email, token); setNote(L('أرسلنا رابط تغيير كلمة المرور إلى بريدك.', 'We sent a link to change your password.')); }
    } catch (err) {
      const m = String(err?.message || '');
      setError(/failed to fetch|network/i.test(m) ? t('login.networkError') : m || L('تعذّر الدخول', 'Could not sign in'));
      captcha.current?.reset?.();
    } finally { setBusy(false); }
  };
  const withGoogle = () => {
    // Google returns to an address My Zord already allows, which then brings the member here.
    try { localStorage.setItem('zord_return_to', JSON.stringify({ to: `/${brand.slug}/`, at: Date.now() })); } catch { /* lands in My Zord */ }
    base44.auth.loginWithProvider('google', '/').catch((e) => setError(e.message));
  };
  const text = 'min-h-11 text-[14px] font-bold text-primary';
  return (
    <main dir={L.dir} className="grid min-h-dvh bg-background font-cairo text-foreground md:grid-cols-2">
      <section className="flex flex-col justify-end px-6 pb-7 pt-[calc(var(--safe-top)+44px)] md:justify-center md:bg-primary md:px-[8vw] md:text-primary-foreground">
        <Mark size={58} className="md:hidden" />
        <h1 className="mt-4 text-[38px] font-black leading-none md:mt-0 md:text-[clamp(52px,6.4vw,104px)]" dir="ltr" style={{ textAlign: L.dir === 'rtl' ? 'right' : 'left' }}>{brand.name}</h1>
        <p className="mt-3 max-w-[24ch] text-[16px] leading-relaxed text-muted-foreground md:text-[21px] md:text-current">{L(brand.tagline.ar, brand.tagline.en)}</p>
      </section>
      <section className="flex flex-col justify-start px-6 pb-10 md:justify-center md:px-[6vw]">
        <form onSubmit={submit} className="w-full max-w-[420px] space-y-3">
          <h2 className="text-[20px] font-black">{{ in: L('تسجيل الدخول', 'Sign in'), up: L('حساب جديد', 'New account'), code: L('أدخل الرمز المرسل إلى بريدك', 'Enter the code we e-mailed you'), forgot: L('نسيت كلمة المرور', 'Forgot password') }[mode]}</h2>
          <p className="!mt-1 text-[13.5px] leading-relaxed text-muted-foreground">{mode === 'code' ? <span dir="ltr">{email}</span> : L('حسابك في My Zord يعمل هنا بنفس البريد وكلمة المرور.', 'Your My Zord account works here with the same e-mail and password.')}</p>
          {mode === 'code' ? <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" autoFocus dir="ltr" aria-label={L('الرمز', 'Code')} className={`${field} h-[52px] text-center text-[22px] tracking-[.3em]`} />
            : <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" placeholder={L('البريد الإلكتروني', 'E-mail')} aria-label={L('البريد الإلكتروني', 'E-mail')} className={`${field} h-[52px] ${L.dir === 'rtl' ? 'placeholder:text-right' : ''}`} />}
          {(mode === 'in' || mode === 'up') && <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} dir="ltr" placeholder={L('كلمة المرور', 'Password')} aria-label={L('كلمة المرور', 'Password')} className={`${field} h-[52px] ${L.dir === 'rtl' ? 'placeholder:text-right' : ''}`} />}
          {mode === 'up' && <p className="text-[12.5px] text-muted-foreground">{L('8 خانات على الأقل، فيها حرف ورقم.', 'At least 8 characters with a letter and a number.')}</p>}
          {captchaConfigured && mode !== 'code' && <CaptchaField ref={captcha} />}
          {error && <p role="alert" className="text-[13.5px] font-bold text-[#ff8c9b]">{error}</p>}
          {note && <p role="status" className="text-[13.5px] font-bold">{note}</p>}
          <button type="submit" disabled={busy} className={`${solid} h-[52px] w-full text-[15px]`}>{busy ? L('لحظة…', 'One moment…') : { in: L('دخول', 'Sign in'), up: L('إنشاء الحساب', 'Create account'), code: L('تأكيد', 'Confirm'), forgot: L('إرسال الرابط', 'Send link') }[mode]}</button>
          {google && (mode === 'in' || mode === 'up') && <button type="button" onClick={withGoogle} className={`${plain} h-[52px] w-full`}><GoogleIcon className="h-5 w-5" />{L('المتابعة بحساب Google', 'Continue with Google')}</button>}
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            {mode === 'in' ? <><button type="button" className={text} onClick={() => turn('up')}>{L('إنشاء حساب جديد', 'Create an account')}</button><button type="button" className={text} onClick={() => turn('forgot')}>{L('نسيت كلمة المرور؟', 'Forgot password?')}</button></>
              : <button type="button" className={text} onClick={() => turn('in')}>{L('لدي حساب', 'I have an account')}</button>}
            {mode === 'code' && <button type="button" className={text} onClick={() => base44.auth.resendOtp(email).then(() => setNote(L('أرسلنا رمزًا جديدًا.', 'We sent a new code.')), (e) => setError(e.message))}>{L('إرسال رمز جديد', 'Send a new code')}</button>}
          </div>
        </form>
        <button type="button" lang={L.lang === 'en' ? 'ar' : 'en'} onClick={() => setLang(L.lang === 'en' ? 'ar' : 'en')} className="mt-4 min-h-11 self-start text-[13.5px] text-muted-foreground">{L.lang === 'en' ? 'العربية' : 'English'}</button>
      </section>
    </main>
  );
}
