import { useRef, useState } from 'react';
import { EMOJI, recentEmoji, usedEmoji } from '@/lib/chat/emoji';
import { useText } from './ui';

/** For keyboards that have no emoji of their own. */
export default function EmojiPicker({ onPick }) {
  const L = useText();
  const [recent] = useState(recentEmoji);
  const box = useRef(null);
  const pick = (e) => { usedEmoji(e); onPick(e); };
  const grid = (all) => <div className="grid grid-cols-[repeat(auto-fill,minmax(42px,1fr))]">{all.map((e) => <button key={e} type="button" onPointerDown={(x) => x.preventDefault()} onClick={() => pick(e)} aria-label={e} className="grid h-[42px] place-items-center rounded-xl text-[25px] hover:bg-ink/[0.09]">{e}</button>)}</div>;
  return (
    <div className="mb-2 overflow-hidden rounded-2xl bg-ink/[0.06]">
      <div role="toolbar" aria-label={L('أقسام الرموز', 'Emoji groups')} className="flex border-b border-ink/[0.08] px-1">
        {EMOJI.map(({ icon }, i) => <button key={icon} type="button" onPointerDown={(x) => x.preventDefault()} onClick={() => { const el = box.current.children[i + (recent.length ? 1 : 0)]; box.current.scrollTo({ top: el.offsetTop, behavior: 'smooth' }); }} aria-label={L(`القسم ${icon}`, `Group ${icon}`)} className="grid h-11 flex-1 place-items-center text-[19px] grayscale hover:grayscale-0">{icon}</button>)}
      </div>
      <div ref={box} className="relative h-[230px] overflow-y-auto overscroll-contain p-2">
        {recent.length > 0 && <section className="mb-2 border-b border-ink/[0.08] pb-2" aria-label={L('استعملتها مؤخرا', 'Recently used')}>{grid(recent)}</section>}
        {EMOJI.map(({ icon, all }) => <section key={icon}>{grid(all)}</section>)}
      </div>
    </div>
  );
}
