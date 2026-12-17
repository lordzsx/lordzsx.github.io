import { useState } from 'react';
import { Trash2, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '@/api/base44Client';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/clear-whatsapp-channel`;

/**
 * Admin-only maintenance tool: wipes every post currently in the official
 * WhatsApp Channel. Destructive and irreversible on WhatsApp's side, so this
 * is a staged flow (check the real count first, then type a literal
 * confirmation) rather than a single button.
 */
export default function ClearWhatsAppPanel() {
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(null); // null = not checked yet
  const [confirmText, setConfirmText] = useState('');
  const [result, setResult] = useState(null);
  const [debug, setDebug] = useState(null);

  const call = async (payload) => {
    const { data: { session } } = await supabase.auth.getSession();
    const r = await fetch(FN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify(payload),
    });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };

  const checkCount = async () => {
    setBusy(true); setResult(null); setDebug(null);
    try {
      const { status, data } = await call({ action: 'count' });
      if (status === 403) { setResult({ ok: false, text: 'هذه الميزة للمشرفين فقط' }); }
      else if (status === 400 && data.error === 'whatsapp_not_configured') { setResult({ ok: false, text: 'قناة واتساب غير مُفعّلة حالياً' }); }
      else if (!data.ok) { setResult({ ok: false, text: 'تعذّر الفحص' }); if (data.debug_first_page) setDebug(data.debug_first_page); }
      else { setCount(data.found); if (data.found === 0 && data.debug_first_page) setDebug(data.debug_first_page); }
    } catch { setResult({ ok: false, text: 'تعذّر الاتصال' }); }
    setBusy(false);
  };

  const deleteAll = async () => {
    if (confirmText !== 'حذف') return;
    setBusy(true); setResult(null);
    try {
      const { status, data } = await call({ action: 'delete', confirm: 'DELETE' });
      if (status === 403) setResult({ ok: false, text: 'هذه الميزة للمشرفين فقط' });
      else if (!data.ok) setResult({ ok: false, text: 'فشلت العملية' });
      else {
        setResult({ ok: true, text: `تم حذف ${data.deleted} من ${data.found}${data.failed ? ` (فشل حذف ${data.failed})` : ''}` });
        setCount(0); setConfirmText('');
      }
    } catch { setResult({ ok: false, text: 'تعذّر الاتصال' }); }
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-3 space-y-2.5">
      <p className="text-sm font-black text-foreground flex items-center gap-2"><Trash2 size={15} className="text-red-400" /> حذف منشورات قناة واتساب</p>
      <p className="text-[10.5px] text-muted-foreground flex items-start gap-1.5">
        <AlertTriangle size={13} className="text-red-400 shrink-0 mt-0.5" />
        يحذف كل المنشورات الحالية في قناة My Zord الرسمية على واتساب نهائياً — لا يمكن التراجع عن هذا.
      </p>

      {count === null && (
        <button onClick={checkCount} disabled={busy}
          className="w-full h-10 rounded-xl bg-muted/30 border border-border/40 text-sm font-bold disabled:opacity-40 flex items-center justify-center gap-2">
          {busy ? <Loader2 size={16} className="animate-spin" /> : null} تحقق من عدد المنشورات أولاً
        </button>
      )}

      {count !== null && count > 0 && (
        <>
          <p className="text-xs font-bold text-foreground">عدد المنشورات الموجودة حالياً: <span className="text-red-400">{count}</span></p>
          <p className="text-[10.5px] text-muted-foreground">للتأكيد، اكتب كلمة <span className="font-mono">حذف</span> في الحقل ثم اضغط الزر</p>
          <input value={confirmText} onChange={e => setConfirmText(e.target.value)} placeholder="حذف"
            className="w-full bg-background border border-red-500/30 rounded-xl px-3 h-10 text-sm outline-none focus:border-red-400/60" />
          <button onClick={deleteAll} disabled={busy || confirmText !== 'حذف'}
            className="w-full h-10 rounded-xl bg-red-500 text-white text-sm font-black disabled:opacity-40 flex items-center justify-center gap-2">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={15} />} حذف جميع المنشورات نهائياً
          </button>
        </>
      )}

      {count === 0 && <p className="text-xs font-bold text-neon">لا توجد منشورات حالياً في القناة</p>}

      {result && <p className={`text-xs font-bold ${result.ok ? 'text-neon' : 'text-red-400'}`}>{result.text}</p>}
      {debug && (
        <div className="rounded-xl bg-background/70 border border-border/30 p-2.5">
          <p className="text-[10px] font-bold text-muted-foreground mb-1">لم يتم العثور على معرّفات رسائل متوقعة — هذه استجابة الصفحة الأولى الخام لتشخيص الشكل الفعلي:</p>
          <pre dir="ltr" className="whitespace-pre-wrap break-words text-[9.5px] leading-relaxed text-foreground/70 font-mono max-h-48 overflow-auto">{JSON.stringify(debug, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
