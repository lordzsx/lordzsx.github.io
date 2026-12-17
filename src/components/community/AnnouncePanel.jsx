import { useState } from 'react';
import { Megaphone, Loader2 } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { buildChannelMessage, buildWhatsAppMessage } from '@/lib/channelMessages';

const KINDS = [
  { id: 'update', label: 'تحديث' },
  { id: 'news', label: 'خبر' },
  { id: 'problem', label: 'مشكلة' },
  { id: 'fixed', label: 'تم الإصلاح' },
];
const CHANNELS = [
  { id: 'telegram', label: 'تيليجرام' },
  { id: 'discord', label: 'ديسكورد' },
  { id: 'whatsapp', label: 'واتساب' },
];

/** Admin-only: post one formatted announcement to the selected channels. */
export default function AnnouncePanel() {
  const [kind, setKind] = useState('news');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [spoiler, setSpoiler] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [channels, setChannels] = useState(() => CHANNELS.map((c) => c.id));
  const lines = body.split('\n').map(l => l.trim()).filter(Boolean);
  const preview = buildChannelMessage({ kind, title: title.trim(), lines });
  const waPreview = buildWhatsAppMessage({ kind, title: title.trim(), lines, spoiler });
  const toggleChannel = (id) => setChannels((prev) => (
    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
  ));

  const send = async () => {
    if (!title.trim() || busy) return;
    setBusy(true); setResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/announce`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({
          kind, title: title.trim(), lines, channels, message: preview,
          image_url: imageUrl.trim() || undefined,
          spoiler,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 403) setResult({ ok: false, text: 'هذه الميزة للمشرفين فقط' });
      else if (!d.ok) setResult({ ok: false, text: 'لم يُرسل. تحقق من ربط القنوات' });
      else {
        const sentIds = Array.isArray(d.channels)
          ? d.channels
          : CHANNELS.filter((c) => (c.id === 'discord' ? d.discord : c.id === 'telegram' ? d.telegram : d.whatsapp)).map((c) => c.id);
        const sent = sentIds.map((id) => CHANNELS.find((c) => c.id === id)?.label || id);
        setResult({ ok: true, text: `تم الإرسال: ${sent.length ? sent.join(' و ') : 'القنوات المختارة'}` });
        setTitle(''); setBody(''); setImageUrl(''); setSpoiler(false);
      }
    } catch { setResult({ ok: false, text: 'تعذّر الاتصال' }); }
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-border/40 bg-muted/15 p-3 space-y-2.5">
      <p className="text-sm font-black text-foreground flex items-center gap-2"><Megaphone size={15} className="text-neon" /> إعلان رسمي</p>
      <p className="text-[10.5px] text-muted-foreground">اختر القنوات، وستُرسل نفس الرسالة المنسّقة إلى كل قناة متاحة</p>
      <div className="flex gap-1.5">
        {KINDS.map(k => (
          <button key={k.id} onClick={() => setKind(k.id)}
            className={`flex-1 h-8 rounded-lg text-[11px] font-bold ${kind === k.id ? 'bg-neon text-primary-foreground' : 'bg-muted/30 text-muted-foreground'}`}>{k.label}</button>
        ))}
      </div>
      <div className="flex gap-1.5">
        {CHANNELS.map(c => (
          <button key={c.id} onClick={() => toggleChannel(c.id)}
            className={`flex-1 h-8 rounded-lg text-[10.5px] font-bold border ${channels.includes(c.id) ? 'border-neon/40 bg-neon/10 text-neon' : 'border-border/30 bg-muted/20 text-muted-foreground'}`}>
            {c.label}
          </button>
        ))}
      </div>
      <input value={title} onChange={e => setTitle(e.target.value)} maxLength={180} placeholder="العنوان"
        className="w-full bg-background border border-border/40 rounded-xl px-3 h-10 text-sm outline-none focus:border-neon/50" />
      <textarea value={body} onChange={e => setBody(e.target.value)} rows={4} maxLength={3000} placeholder="كل سطر يصبح نقطة في الإعلان"
        className="w-full bg-background border border-border/40 rounded-xl px-3 py-2 text-sm outline-none focus:border-neon/50 resize-none" />
      {channels.includes('whatsapp') && (
        <>
          <input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="رابط صورة/بوستر (اختياري — يُرفق مع منشور واتساب)"
            className="w-full bg-background border border-border/40 rounded-xl px-3 h-10 text-sm outline-none focus:border-neon/50" dir="ltr" />
          <label className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground px-0.5 cursor-pointer select-none">
            <input type="checkbox" checked={spoiler} onChange={e => setSpoiler(e.target.checked)} className="accent-neon" />
            يحتوي على حرق (سبويلر) — أضف تحذيراً واضحاً في منشور واتساب
          </label>
        </>
      )}
      <div className="rounded-xl bg-background/70 border border-border/30 p-2.5">
        <p className="text-[10px] font-bold text-muted-foreground mb-1">معاينة الرسالة (ديسكورد/تيليجرام)</p>
        <pre dir="rtl" className="whitespace-pre-wrap break-words text-[10.5px] leading-relaxed text-foreground/75 font-sans">{preview}</pre>
      </div>
      {channels.includes('whatsapp') && (
        <div className="rounded-xl bg-background/70 border border-border/30 p-2.5">
          <p className="text-[10px] font-bold text-muted-foreground mb-1">معاينة منشور واتساب</p>
          <pre dir="rtl" className="whitespace-pre-wrap break-words text-[10.5px] leading-relaxed text-foreground/75 font-sans">{waPreview}</pre>
        </div>
      )}
      <button onClick={send} disabled={!title.trim() || !channels.length || busy}
        className="w-full h-10 rounded-xl bg-neon text-primary-foreground text-sm font-black disabled:opacity-40 flex items-center justify-center gap-2">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Megaphone size={15} />} إرسال إلى كل القنوات
      </button>
      {result && <p className={`text-xs font-bold ${result.ok ? 'text-neon' : 'text-red-400'}`}>{result.text}</p>}
    </div>
  );
}
