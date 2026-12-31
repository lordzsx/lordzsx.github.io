import { AnimatePresence, motion } from 'framer-motion';
import { Check, Download, FileText, X } from 'lucide-react';
import { clearTransfer, refuseFile, saveFile, takeFile, useTransfers } from '@/lib/chat/direct';
import { fileSize } from '@/lib/chat/format';
import { useMine } from '@/lib/chat/me';
import { iconBtn, plain, solid, useText } from './ui';

/** Files going straight from device to device, above the writing box. */
export default function Transfers({ chat, name }) {
  const L = useText();
  const me = useMine();
  const all = useTransfers().filter((t) => t.chat === chat);
  const line = (t) => {
    if (t.state === 'failed') return { no_answer: L('لم يرد', 'No answer'), no_link: L('شبكة أحدكما لا تسمح بالاتصال المباشر', 'One of your networks does not allow a direct connection'), stopped: L('أُلغي الإرسال', 'Cancelled') }[t.why] || L('انقطع الاتصال، أعد المحاولة', 'The connection dropped, try again');
    if (t.state === 'refused') return L('رُفض الملف', 'Declined');
    if (t.state === 'link') return L('جارٍ الوصل بين الجهازين', 'Connecting the devices');
    if (t.state === 'done') return t.way === 'out' ? L('وصل', 'Delivered') : L('وصل، احفظه قبل إغلاق الصفحة', 'Received, save it before closing the page');
    if (t.state === 'ask') return t.way === 'out' ? L(`بانتظار ${name}`, `Waiting for ${name}`) : L(`يرسل لك ${name} ملفا، ${fileSize(t.size)}`, `${name} is sending you a file, ${fileSize(t.size)}`);
    return `${fileSize(t.done)} / ${fileSize(t.size)}`;
  };
  return (
    <AnimatePresence initial={false}>{all.map((t) => (
      <motion.div key={t.id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="shrink-0 overflow-hidden border-t border-ink/[0.09]" data-zord-busy={["link", "go", "ask"].includes(t.state) || (t.way === "in" && t.state === "done") ? "" : undefined}>
        <div className="flex items-center gap-3 px-3 py-2">
          <FileText size={22} className="shrink-0 text-primary" />
          <span className="min-w-0 flex-1" aria-live="polite">
            <b className="block truncate text-[13.5px]"><bdi>{t.name}</bdi></b>
            <span className="block text-[12.5px] tabular-nums text-muted-foreground">{line(t)}</span>
            {t.state === 'go' && <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-ink/[0.12]"><span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${(t.done / t.size) * 100}%` }} /></span>}
          </span>
          {t.way === 'in' && t.state === 'ask' ? <>
            <button type="button" className={`${solid} !px-3`} onClick={() => takeFile(chat, me.user_id, t.id)}>{L('استلام', 'Accept')}</button>
            <button type="button" className={`${plain} !px-3`} onClick={() => refuseFile(chat, me.user_id, t.id)}>{L('رفض', 'Decline')}</button>
          </> : <>
            {t.way === 'in' && t.state === 'done' && <button type="button" className={`${solid} !px-3`} onClick={() => saveFile(t)}><Download size={16} />{L('حفظ', 'Save')}</button>}
            {t.way === 'out' && t.state === 'done' && <Check size={18} className="text-primary" />}
            <button type="button" className={iconBtn} onClick={() => clearTransfer(t.id)} aria-label={['done', 'failed', 'refused'].includes(t.state) ? L('إخفاء', 'Hide') : L('إلغاء', 'Cancel')}><X size={18} /></button>
          </>}
        </div>
      </motion.div>))}
    </AnimatePresence>
  );
}
