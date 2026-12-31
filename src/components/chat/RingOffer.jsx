import { useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { enablePush, pushOn, pushSupported } from '@/lib/chat/push';
import { useMine } from '@/lib/chat/me';
import { say, solid, useText } from './ui';

const KEY = 'zord_chat_ring_later';
const later = () => { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < 14 * 86400000; } catch { return false; } };

/** Calls reach a closed app only after the member allows notifications, so ask once, in place. */
export default function RingOffer() {
  const L = useText();
  const me = useMine();
  const [open, setOpen] = useState(() => pushSupported() && !pushOn(me.user_id) && Notification.permission !== 'denied' && !later());
  const [busy, setBusy] = useState(false);
  if (!open) return null;
  const close = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* this visit only */ } setOpen(false); };
  const allow = async () => {
    setBusy(true);
    try { await enablePush(me.user_id); setOpen(false); say(L('ستصلك الرسائل والمكالمات والموقع مغلق', 'Messages and calls will reach you while the site is closed')); }
    catch (e) { if (e.message === 'denied') close(); else say(L('تعذر التفعيل، حاول بعد قليل', 'Could not turn it on, try again shortly')); }
    finally { setBusy(false); }
  };
  return (
    <section className="mb-4 flex items-center gap-3 rounded-2xl bg-ink/[0.06] py-3 pe-1.5 ps-4">
      <BellRing size={24} className="shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-[13.5px] leading-relaxed"><b className="block text-[14.5px]">{L('تنبيهات الرسائل والمكالمات', 'Message and call alerts')}</b><span className="text-muted-foreground">{L('تصلك حتى والموقع مغلق', 'Even when the site is closed')}</span></p>
      <button type="button" disabled={busy} onClick={allow} className={solid}>{busy ? L('لحظة…', 'One moment…') : L('تفعيل', 'Turn on')}</button>
      <button type="button" onClick={close} aria-label={L('لاحقًا', 'Later')} className="grid h-11 w-9 shrink-0 place-items-center text-ink/60"><X size={18} /></button>
    </section>
  );
}
