import { useState } from 'react';
import { MonitorPlay } from 'lucide-react';
import PlayerSheet from '@/components/player/Sheet';
import { useParty } from '@/lib/chat/party';
import { Count, PartyPanel } from './PartyLayer';
import { useText } from './ui';

/** Over an episode in another site's player: it cannot be steered, but the talk goes on. */
export default function PartyBar() {
  const L = useText();
  const party = useParty();
  const [open, setOpen] = useState(false);
  if (!party.on) return null;
  return (
    <>
      <Count n={party.count} L={L} />
      {!open && <button type="button" onClick={() => setOpen(true)} className="fixed bottom-[calc(var(--safe-bottom)+18px)] left-3 z-[178] flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 font-cairo text-[13.5px] font-black text-primary-foreground shadow-2xl"><MonitorPlay size={18} />{L('المشاهدة معا', 'Together')}</button>}
      <PlayerSheet open={open} onClose={() => setOpen(false)} side={window.innerWidth > 900} dir={L.dir} closeLabel={L('إغلاق', 'Close')} title={L('المشاهدة معا', 'Watching together')} hint={party.title}><PartyPanel onClose={() => setOpen(false)} /></PlayerSheet>
    </>
  );
}
