import { useState } from 'react';
import { Check, Volume2 } from 'lucide-react';
import { RINGS, TONES, choose, chosen, play } from '@/lib/chat/tones';
import { Sheet, useText } from './ui';

/** Pick the ring and the message tone; a press plays it and keeps it. */
export default function SoundSheet({ open, onClose }) {
  const L = useText();
  const [, redraw] = useState(0);
  const list = (title, key, all, fallback) => (
    <section className="mb-4"><h3 className="mb-1 text-[13px] font-bold text-muted-foreground">{title}</h3>
      {Object.entries(all).map(([id, tone]) => {
        const on = chosen(key, all, fallback) === id;
        return <button key={id} type="button" aria-pressed={on} onClick={() => { choose(key, id); play(tone); redraw((n) => n + 1); }} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-start text-[14px] font-bold ${on ? 'bg-primary/15 text-primary' : ''}`}><Volume2 size={17} /><span className="flex-1">{L(tone[0], tone[1])}</span>{on && <Check size={18} />}</button>;
      })}
    </section>
  );
  return (
    <Sheet open={open} onClose={onClose} title={L('الأصوات والرنات', 'Sounds and ringtones')} tall>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        {list(L('رنة المكالمات', 'Call ringtone'), 'zord-ring', RINGS, 'zord')}
        {list(L('نغمة الرسائل', 'Message tone'), 'zord-tone', TONES, 'quest')}
        <p className="text-[12px] text-muted-foreground">{L('تعمل والتطبيق مفتوح. إشعارات الهاتف تستخدم أصوات الجهاز.', 'Heard while the app is open. Phone notifications use the device sounds.')}</p>
      </div>
    </Sheet>
  );
}
