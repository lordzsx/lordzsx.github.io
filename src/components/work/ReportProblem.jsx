import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Flag, Loader2, WifiOff } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import { toast } from '@/components/ui/use-toast';
import { enterToSend } from '@/lib/enterToSend';
import { useLang } from '@/lib/i18n';
import { useOnline } from '@/lib/online';
import { REPORT_KINDS, sendWorkReport } from '@/lib/workReports';

const RESULT = {
  sent: ['وصل بلاغك إلى الإدارة', 'Your report reached the admins'],
  saved: ['حُفظ بلاغك، وسيُرسل عند عودة الاتصال', 'Saved. It goes out when you are back online'],
  again: ['أرسلت هذا البلاغ اليوم، وهو عند الإدارة', 'You already reported this today'],
  limit: ['وصلت إلى حد بلاغات اليوم. جرّب غدًا', 'You reached today’s limit. Try again tomorrow'],
};
const FIELD = 'w-full rounded-xl border border-white/[0.14] bg-white/[0.05] px-3.5 text-[16px] text-foreground outline-none placeholder:text-muted-foreground focus:border-primary';

/** The quiet "report a problem" button of a work page, with its sheet. */
export default function ReportProblem({ type, id, source = '', title, number = null, film = false, preset = '', className = '', sheetLayer = undefined }) {
  const { lang } = useLang();
  const L = (pair) => pair[lang === 'en' ? 1 : 0];
  const { pathname } = useLocation();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('');
  const [at, setAt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const start = () => { setKind(preset); setAt(preset ? '' : number ? String(number) : ''); setNote(''); setFailed(false); setOpen(true); };
  const kinds = REPORT_KINDS.filter((k) => !k.only || k.only === type);
  const label = preset === 'chapter' ? L(['أبلغ عن فصل ناقص', 'Report a missing chapter']) : L(['إبلاغ عن مشكلة', 'Report a problem']);
  const numbered = !film && REPORT_KINDS.find((k) => k.id === kind)?.numbered;
  const ready = kind && (kind !== 'other' || note.trim());

  const send = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await sendWorkReport({ type, id, source, title, kind, number: numbered ? at : '', note, lang, path: pathname });
      toast({ title: L(RESULT[result]) });
      setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={start} className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-[12.5px] font-bold text-white/65 transition-colors hover:text-white active:scale-[.97] ${className}`}>
        <Flag size={15} aria-hidden="true" /> {label}
      </button>
      <BottomSheet layer={sheetLayer} open={open} onClose={() => setOpen(false)} title={label}>
        <form className="space-y-3 overflow-y-auto px-5 pb-5" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <p className="truncate text-[13px] text-muted-foreground"><bdi>{title}</bdi></p>
          {!preset && <div role="radiogroup" aria-label={L(['نوع المشكلة', 'What is wrong'])} className="space-y-1">
            {kinds.map((k) => (
              <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)}
                className={`flex min-h-12 w-full items-center rounded-xl px-4 text-start text-[14px] font-bold transition-colors ${kind === k.id ? 'bg-primary text-primary-foreground' : 'bg-white/[0.05] hover:bg-white/[0.09]'}`}>
                {lang === 'en' ? k.en : k.ar}
              </button>
            ))}
          </div>}
          {numbered && (
            <label className="flex items-center gap-3 text-[13.5px] font-bold">
              <span className="shrink-0">{type === 'manga' ? L(['رقم الفصل', 'Chapter number']) : L(['رقم الحلقة', 'Episode number'])}</span>
              <input value={at} onChange={(e) => setAt(e.target.value.replace(/[^\d.]/g, ''))} onKeyDown={enterToSend(send)} inputMode="decimal" maxLength={7} dir="ltr"
                placeholder={L(['اختياري', 'Optional'])} className={`${FIELD} h-12 min-w-0 flex-1 text-center`} />
            </label>
          )}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={enterToSend(send)} maxLength={500} rows={2} dir={note ? 'auto' : undefined}
            aria-label={L(['تفاصيل البلاغ', 'Report details'])}
            placeholder={kind === 'other' ? L(['اكتب ما المشكلة', 'Tell us what is wrong']) : L(['تفاصيل إضافية (اختياري)', 'More details (optional)'])} className={`${FIELD} py-3`} />
          {!online && <p className="flex items-center gap-2 text-[12.5px] text-muted-foreground"><WifiOff size={15} className="shrink-0" /> {L(['لا يوجد اتصال. سيُرسل بلاغك عند عودته.', 'You are offline. Your report goes out when you reconnect.'])}</p>}
          {failed && <p role="alert" className="text-[13px] font-bold text-rose-300">{L(['لم يصل البلاغ. أعد المحاولة بعد قليل.', 'The report did not go through. Try again in a moment.'])}</p>}
          <button type="submit" disabled={!ready || busy} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-black text-primary-foreground transition-transform active:scale-[.97] disabled:opacity-45">
            {busy && <Loader2 size={16} className="animate-spin" />} {L(['إرسال البلاغ', 'Send report'])}
          </button>
        </form>
      </BottomSheet>
    </>
  );
}
