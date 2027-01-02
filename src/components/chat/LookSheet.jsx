import { Check } from 'lucide-react';
import { SIZES, WALLS, setLook, useLook } from '@/lib/chat/extras';
import { Sheet, useText } from './ui';
import { Choice } from './Choice';

/** How every chat looks, tried on a small one. Follows the account. */
export default function LookSheet({ open, onClose }) {
  const L = useText();
  const look = useLook();
  const names = { glow: L('توهج', 'Glow'), plain: L('أسود', 'Black'), dots: L('نقاط المانجا', 'Manga dots'), speed: L('خطوط السرعة', 'Speed lines'), night: L('ليل', 'Night') };
  return (
    <Sheet open={open} onClose={onClose} title={L('مظهر المحادثات', 'Chat look')}>
      <div className="overflow-y-auto px-5 pb-5">
        <div aria-hidden="true" data-wall={look.wall} data-bubble={look.bubble} style={/** @type {any} */ ({ '--chat-size': `${look.size}px` })} className="chat-room flex flex-col gap-1.5 overflow-hidden rounded-2xl border border-ink/[0.1] p-3">
          <span className="chat-bubble self-start"><span>{L('وصلت الحلقة الجديدة!', 'The new episode is out!')}</span></span>
          <span className="chat-bubble is-mine self-end"><span>{L('لا تحرقها علي', 'No spoilers please')}</span></span>
        </div>
        <p className="mb-2 mt-4 text-[14.5px] font-bold">{L('الخلفية', 'Background')}</p>
        <div role="radiogroup" aria-label={L('الخلفية', 'Background')} className="grid grid-cols-5 gap-2">
          {WALLS.map((w) => (
            <button key={w} type="button" role="radio" aria-checked={look.wall === w} onClick={() => setLook({ wall: w })} className="self-start text-[11.5px] font-bold leading-tight">
              <span data-wall={w} className={`chat-room mb-1.5 grid aspect-[3/4] place-items-center overflow-hidden rounded-xl border-2 ${look.wall === w ? 'border-primary' : 'border-ink/[0.14]'}`}>{look.wall === w && <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground"><Check size={16} strokeWidth={3} /></span>}</span>{names[w]}
            </button>
          ))}
        </div>
        <Choice title={L('لون رسائلي', 'My messages')} value={look.bubble} onChange={(bubble) => setLook({ bubble })} options={[['solid', L('قوي', 'Bold')], ['soft', L('هادئ', 'Calm')], ['ocean', L('بحري', 'Ocean')], ['forest', L('أخضر', 'Green')], ['violet', L('بنفسجي', 'Violet')]]} />
        <Choice title={L('حجم النص', 'Text size')} value={look.size} onChange={(size) => setLook({ size })} options={SIZES.map((n, i) => [n, [L('صغير', 'Small'), L('عادي', 'Normal'), L('كبير', 'Large'), L('أكبر', 'Larger')][i]])} />
      </div>
    </Sheet>
  );
}
