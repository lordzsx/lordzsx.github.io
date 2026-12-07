import { useState } from 'react';
import { Megaphone, Loader2 } from 'lucide-react';
import { supabase } from '@/api/base44Client';

const KINDS = [
  { id: 'update', label: 'تحديث' },
  { id: 'news', label: 'خبر' },
  { id: 'problem', label: 'مشكلة' },
  { id: 'fixed', label: 'تم الإصلاح' },
];

/** Admin-only: post one announcement to Discord + Telegram together. */
export default function AnnouncePanel() {
  const [kind, setKind] = useState('news');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const send = async () => {
    if (!title.trim() || busy) return;
    setBusy(true); setResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/announce`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ kind, title: title.trim(), lines: body.split('\n').map(l => l.trim()).filter(Boolean) }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 403) setResult({ ok: false, text: 'هذه الميزة للمشرفين فقط' });
      else if (!d.ok) setResult({ ok: false, text: 'لم يُرسل. تحقق من ربط القنوات' });
      else {
        setResult({ ok: true, text: `تم الإرسال: ${[d.discord && 'ديسكورد', d.telegram && 'تيليجرام'].filter(Boolean).join(' و ')}` });
        setTitle(''); setBody('');
      }
    } catch { setResult({ ok: false, text: 'تعذّر الاتصال' }); }
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-border/40 bg-muted/15 p-3 space-y-2.5">
      <p className="text-sm font-black text-foreground flex items-center gap-2"><Megaphone size={15} className="text-neon" /> إعلان رسمي</p>
      <p className="text-[10.5px] text-muted-foreground">يُرسل مرة واحدة إلى ديسكورد وتيليجرام معاً</p>
      <div className="flex gap-1.5">
        {KINDS.map(k => (
          <button key={k.id} onClick={() => setKind(k.id)}
            className={`flex-1 h-8 rounded-lg text-[11px] font-bold ${kind === k.id ? 'bg-neon text-primary-foreground' : 'bg-muted/30 text-muted-foreground'}`}>{k.label}</button>
        ))}
      </div>
      <input value={title} onChange={e => setTitle(e.target.value)} maxLength={180} placeholder="العنوان"
        className="w-full bg-background border border-border/40 rounded-xl px-3 h-10 text-sm outline-none focus:border-neon/50" />
      <textarea value={body} onChange={e => setBody(e.target.value)} rows={4} maxLength={3000} placeholder="كل سطر يصبح نقطة في الإعلان"
        className="w-full bg-background border border-border/40 rounded-xl px-3 py-2 text-sm outline-none focus:border-neon/50 resize-none" />
      <button onClick={send} disabled={!title.trim() || busy}
        className="w-full h-10 rounded-xl bg-neon text-primary-foreground text-sm font-black disabled:opacity-40 flex items-center justify-center gap-2">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Megaphone size={15} />} إرسال إلى كل القنوات
      </button>
      {result && <p className={`text-xs font-bold ${result.ok ? 'text-neon' : 'text-red-400'}`}>{result.text}</p>}
    </div>
  );
}
