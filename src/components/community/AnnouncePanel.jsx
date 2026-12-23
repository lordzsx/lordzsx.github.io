import { useState } from 'react';
import { Megaphone, Loader2 } from 'lucide-react';
import { supabase } from '@/api/base44Client';
import { buildChannelMessage } from '@/lib/channelMessages';
import { announcementImage, buildAnnouncementPost } from '@/lib/whatsappFormat';
import { useLang } from '../../lib/i18n';

/** Admin-only: post one formatted announcement to the selected channels. */
export default function AnnouncePanel() {
  const { t, dir } = useLang();
  const KINDS = [
    { id: 'update', label: t('announcePanel.kindUpdate') },
    { id: 'news', label: t('announcePanel.kindNews') },
    { id: 'problem', label: t('announcePanel.kindProblem') },
    { id: 'fixed', label: t('announcePanel.kindFixed') },
  ];
  const CHANNELS = [
    { id: 'telegram', label: t('announcePanel.channelTelegram') },
    { id: 'discord', label: t('announcePanel.channelDiscord') },
    { id: 'whatsapp', label: t('announcePanel.channelWhatsapp') },
  ];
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
  const waPreview = buildAnnouncementPost({ kind, title: title.trim(), lines, spoiler });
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
      if (r.status === 403) setResult({ ok: false, text: t('announcePanel.adminsOnly') });
      else if (!d.ok) setResult({ ok: false, text: t('announcePanel.notSentCheckChannels') });
      else {
        const sentIds = Array.isArray(d.channels)
          ? d.channels
          : CHANNELS.filter((c) => (c.id === 'discord' ? d.discord : c.id === 'telegram' ? d.telegram : d.whatsapp)).map((c) => c.id);
        const sent = sentIds.map((id) => CHANNELS.find((c) => c.id === id)?.label || id);
        setResult({ ok: true, text: t('announcePanel.sentTo', { channels: sent.length ? sent.join(t('announcePanel.joinAnd')) : t('announcePanel.selectedChannels') }) });
        setTitle(''); setBody(''); setImageUrl(''); setSpoiler(false);
      }
    } catch { setResult({ ok: false, text: t('announcePanel.connectFailed') }); }
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-border/40 bg-muted/15 p-3 space-y-2.5">
      <p className="text-sm font-black text-foreground flex items-center gap-2"><Megaphone size={15} className="text-neon" /> {t('announcePanel.title')}</p>
      <p className="text-[10.5px] text-muted-foreground">{t('announcePanel.subtitle')}</p>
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
      <input value={title} onChange={e => setTitle(e.target.value)} maxLength={180} placeholder={t('announcePanel.titlePlaceholder')}
        className="w-full bg-background border border-border/40 rounded-xl px-3 h-10 text-sm outline-none focus:border-neon/50" />
      <textarea value={body} onChange={e => setBody(e.target.value)} rows={4} maxLength={3000} placeholder={t('announcePanel.bodyPlaceholder')}
        className="w-full bg-background border border-border/40 rounded-xl px-3 py-2 text-sm outline-none focus:border-neon/50 resize-none" />
      {channels.includes('whatsapp') && (
        <>
          <input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder={t('announcePanel.imageUrlPlaceholder')}
            className="w-full bg-background border border-border/40 rounded-xl px-3 h-10 text-sm outline-none focus:border-neon/50" dir="ltr" />
          <label className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground px-0.5 cursor-pointer select-none">
            <input type="checkbox" checked={spoiler} onChange={e => setSpoiler(e.target.checked)} className="accent-neon" />
            {t('announcePanel.spoilerLabel')}
          </label>
        </>
      )}
      <div className="rounded-xl bg-background/70 border border-border/30 p-2.5">
        <p className="text-[10px] font-bold text-muted-foreground mb-1">{t('announcePanel.messagePreview')}</p>
        <pre dir={dir} className="whitespace-pre-wrap break-words text-[10.5px] leading-relaxed text-foreground/75 font-sans">{preview}</pre>
      </div>
      {channels.includes('whatsapp') && (
        <div className="rounded-xl bg-background/70 border border-border/30 p-2.5">
          <p className="text-[10px] font-bold text-muted-foreground mb-1">{t('announcePanel.whatsappPreview')}</p>
          <img src={/^https:\/\/.+/.test(imageUrl.trim()) ? imageUrl.trim() : announcementImage(kind)} alt="" className="w-40 rounded-lg mb-2" />
          <pre dir={dir} className="whitespace-pre-wrap break-words text-[10.5px] leading-relaxed text-foreground/75 font-sans">{waPreview}</pre>
        </div>
      )}
      <button onClick={send} disabled={!title.trim() || !channels.length || busy}
        className="w-full h-10 rounded-xl bg-neon text-primary-foreground text-sm font-black disabled:opacity-40 flex items-center justify-center gap-2">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Megaphone size={15} />} {t('announcePanel.sendToAll')}
      </button>
      {result && <p className={`text-xs font-bold ${result.ok ? 'text-neon' : 'text-red-400'}`}>{result.text}</p>}
    </div>
  );
}
