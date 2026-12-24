import { useState } from 'react';
import { KeyRound, Loader2, ChevronDown } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';

/** Change password: asks for the current one first, then signs out other devices. */
export default function ChangePassword() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (next !== confirm) return setMsg({ err: true, t: t('changePassword.error.mismatch') });
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) return setMsg({ err: true, t: t('changePassword.error.weak') });
    if (next === current) return setMsg({ err: true, t: t('changePassword.error.sameAsCurrent') });
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const email = data.session?.user?.email;
      const check = await supabase.auth.signInWithPassword({ email, password: current });
      if (check.error) { setMsg({ err: true, t: t('changePassword.error.wrongCurrent') }); return; }
      const { error } = await supabase.auth.updateUser({ password: next });
      if (error) { setMsg({ err: true, t: error.message }); return; }
      await supabase.auth.signOut({ scope: 'others' }).catch(() => {});
      setCurrent(''); setNext(''); setConfirm('');
      setMsg({ err: false, t: t('changePassword.success') });
    } finally { setBusy(false); }
  };

  const input = 'w-full rounded-xl border border-border/40 bg-muted/20 px-3 py-2.5 text-sm outline-none focus:border-primary';
  return (
    <div className="py-2">
      <button onClick={() => setOpen(o => !o)} className="flex w-full items-center justify-between py-1.5">
        <span className="flex items-center gap-3 text-sm font-medium text-foreground"><KeyRound size={18} className="text-yellow-400" /> {t('changePassword.title')}</span>
        <ChevronDown size={16} className={`text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <form onSubmit={submit} className="mt-3 space-y-2">
          <input type="password" className={input} placeholder={t('changePassword.placeholder.current')} value={current} onChange={e => setCurrent(e.target.value)} required dir="ltr" autoComplete="current-password" />
          <input type="password" className={input} placeholder={t('changePassword.placeholder.next')} value={next} onChange={e => setNext(e.target.value)} required dir="ltr" autoComplete="new-password" />
          <input type="password" className={input} placeholder={t('changePassword.placeholder.confirm')} value={confirm} onChange={e => setConfirm(e.target.value)} required dir="ltr" autoComplete="new-password" />
          {msg && <p className={`text-xs ${msg.err ? 'text-red-400' : 'text-green-400'}`}>{msg.t}</p>}
          <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50" style={{ background: 'rgb(var(--neon-rgb))' }}>
            {busy && <Loader2 size={14} className="animate-spin" />} {t('changePassword.save')}
          </button>
        </form>
      )}
    </div>
  );
}
