import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, Loader2, MessageCircle } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { useLang } from '../../lib/i18n';

async function call(action, body = {}) {
  const { data, error } = await supabase.functions.invoke('whatsapp', { body: { ...body, action } });
  if (!error) return data;
  const code = await error.context?.json?.().then((d) => d?.error, () => '');
  throw Object.assign(new Error(code || 'failed'), { code });
}

/** Admin-only: link the WhatsApp number that posts in the channel. */
export default function WhatsAppLinkPanel() {
  const { t } = useLang();
  const [state, setState] = useState(null);
  const [phone, setPhone] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const run = useCallback(async (action, body) => {
    setBusy(true); setError('');
    try { setState(await call(action, body)); return true; } catch (e) {
      setError(e.code === 'bad_phone' ? 'badPhone' : 'unavailable');
      return false;
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { run('status'); }, [run]);

  const status = state?.status;
  const checking = status === 'linked' && !state.role;
  const waiting = status === 'requested' || status === 'code' || checking;
  useEffect(() => {
    if (!waiting) return undefined;
    // Quiet refresh: a missed poll is simply tried again.
    const timer = setInterval(() => { call('status').then(setState, () => {}); }, 4000);
    return () => clearInterval(timer);
  }, [waiting]);

  const link = async (e) => {
    e.preventDefault();
    if (await run('link', { phone })) { setPhone(''); setEditing(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(state.code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the code is on screen */ }
  };

  const showForm = state && (editing || ['unlinked', 'logged_out', 'failed'].includes(status));
  const button = 'h-9 px-3 rounded-xl text-xs font-bold border border-border/40 bg-muted/20 text-foreground disabled:opacity-40';

  return (
    <div className="rounded-2xl border border-border/40 bg-muted/15 p-3 space-y-2.5">
      <p className="text-sm font-black text-foreground flex items-center gap-2"><MessageCircle size={15} className="text-neon" /> {t('whatsappLink.title')}</p>
      {!state && !error && <Loader2 size={16} className="animate-spin text-muted-foreground" />}

      {!showForm && status === 'requested' && (
        <p role="status" className="text-xs text-foreground/80 flex items-center gap-2"><Loader2 size={14} className="animate-spin shrink-0" /> {t('whatsappLink.preparing')}</p>
      )}
      {!showForm && status === 'code' && state.code && (
        <div role="status" className="space-y-2">
          <p dir="ltr" className="text-center text-2xl font-black tracking-[0.2em] text-neon py-2 rounded-xl bg-background/70 border border-border/30 select-all">{state.code.slice(0, 4)}-{state.code.slice(4)}</p>
          <p className="text-[11px] leading-relaxed text-foreground/80">{t('whatsappLink.codeHelp')}</p>
          <button type="button" onClick={copy} className={`${button} w-full flex items-center justify-center gap-2`}><Copy size={13} /> {t(copied ? 'whatsappLink.copied' : 'whatsappLink.copy')}</button>
        </div>
      )}
      {!showForm && status === 'linked' && (
        <div className="space-y-2">
          <p role="status" className="text-xs font-bold text-foreground flex items-center gap-2">
            {checking ? <Loader2 size={14} className="animate-spin shrink-0" /> : <CheckCircle2 size={14} className={`shrink-0 ${state.role === 'admin' ? 'text-neon' : 'text-yellow-400'}`} />}
            {t(checking ? 'whatsappLink.checking' : state.role === 'admin' ? 'whatsappLink.linked' : 'whatsappLink.notAdmin')}
          </p>
          {state.detail && <p className="text-[11px] text-yellow-400">{t('whatsappLink.problem')}</p>}
          <p className="text-[11px] text-muted-foreground">{t('whatsappLink.counts', { sent: state.sent_today, waiting: state.waiting })}</p>
          <div className="flex gap-2">
            {!checking && state.role !== 'admin' && <button type="button" disabled={busy} onClick={() => run('recheck')} className={button}>{t('whatsappLink.recheck')}</button>}
            <button type="button" onClick={() => setEditing(true)} className={button}>{t('whatsappLink.relink')}</button>
          </div>
        </div>
      )}

      {showForm && (
        <form onSubmit={link} className="space-y-2">
          <p className="text-[10.5px] text-muted-foreground leading-relaxed">{t('whatsappLink.subtitle')}</p>
          {!editing && status === 'logged_out' && <p className="text-xs font-bold text-yellow-400">{t('whatsappLink.loggedOut')}</p>}
          {!editing && status === 'failed' && <p className="text-xs font-bold text-yellow-400">{t('whatsappLink.failed')}</p>}
          <label htmlFor="whatsapp-link-phone" className="block text-[11px] font-bold text-foreground/80">{t('whatsappLink.phone')}</label>
          <input id="whatsapp-link-phone" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" dir="ltr"
            placeholder="9665xxxxxxxx"
            className="w-full bg-background border border-border/40 rounded-xl px-3 h-10 text-sm outline-none focus:border-neon/50" />
          <div className="flex gap-2">
            <button type="submit" disabled={busy || !phone.trim()} className="flex-1 h-10 rounded-xl bg-neon text-primary-foreground text-sm font-black disabled:opacity-40 flex items-center justify-center gap-2">
              {busy && <Loader2 size={15} className="animate-spin" />} {t('whatsappLink.link')}
            </button>
            {editing && <button type="button" onClick={() => setEditing(false)} className={`${button} h-10`}>{t('whatsappLink.cancel')}</button>}
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-xs font-bold text-red-400">{t(`whatsappLink.${error}`)}</p>}
    </div>
  );
}
