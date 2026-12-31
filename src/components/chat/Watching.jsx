import { useEffect, useState } from 'react';
import { MonitorPlay } from 'lucide-react';
import { backToParty, joinParty, leaveParty, useParty } from '@/lib/chat/party';
import { useMine } from '@/lib/chat/me';
import { plain, solid, useText, useTry } from './ui';

/** Hears in the chat's room whether some of us are watching something now. */
export function useWatching(room) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    if (!room) return undefined;
    const names = new Map();
    let at = null;
    const draw = () => { const live = [...names.values()].filter((n) => Date.now() - n.seen < 11000); setNow(live.length && at ? { names: live.map((n) => n.name), ...at } : null); };
    room.on('party', (d) => {
      if (!d.from) return;
      if (d.k === 'bye') names.delete(d.from);
      else if (typeof d.who?.name === 'string') { names.set(d.from, { name: d.who.name.slice(0, 40), seen: Date.now() }); if (d.at && /^[\w-]{1,40}$/.test(d.at.work)) at = { work: d.at.work, ep: Number(d.at.ep) || 1, title: String(d.at.title || '').slice(0, 200) }; }
      draw();
    });
    const t = setInterval(draw, 3000);
    return () => { clearInterval(t); setNow(null); };
  }, [room]);
  return now;
}

/** The line above the messages: who is watching, and the way in. */
export function WatchingBar({ chat, now }) {
  const L = useText();
  const me = useMine();
  const party = useParty();
  const [run, busy] = useTry();
  const inside = party.on && party.chat === chat;
  if (!inside && !now) return null;
  const title = inside ? party.title : now.title;
  const ep = inside ? party.ep : now.ep;
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-ink/[0.09] bg-primary/10 px-3 py-2">
      <MonitorPlay size={20} className="shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[13.5px]">{inside ? L('أنت في المشاهدة معا', 'You are watching together') : now.names.length > 1 ? L(`${now.names[0]} و${now.names.length - 1} غيره يشاهدون الآن`, `${now.names[0]} and ${now.names.length - 1} more are watching`) : L(`يشاهد الآن: ${now.names[0]}`, `${now.names[0]} is watching`)}</b>
        <span className="block truncate text-[12.5px] text-muted-foreground"><bdi>{title}</bdi>{ep ? ` · ${L(`الحلقة ${ep}`, `Episode ${ep}`)}` : ''}</span>
      </span>
      {inside && <button type="button" onClick={leaveParty} className={`${plain} !px-3`}>{L('خروج', 'Leave')}</button>}
      <button type="button" disabled={busy} onClick={() => (inside ? backToParty() : run(() => joinParty(chat, me, { work: now.work, ep: now.ep, title: now.title })))} className={`${solid} !px-3.5`}>{inside ? L('العودة', 'Back') : L('انضم', 'Join')}</button>
    </div>
  );
}

/** An invitation inside a message. */
export function InviteCard({ chat, invite }) {
  const L = useText();
  const me = useMine();
  const [run, busy] = useTry();
  return (
    <span className="block w-[232px] max-w-full py-1">
      <span className="flex items-center gap-2 text-[12.5px] font-bold opacity-80"><MonitorPlay size={16} />{L('دعوة للمشاهدة معا', 'Invitation to watch together')}</span>
      <b className="mt-1 line-clamp-2 text-[14.5px] leading-snug"><bdi>{invite.title || L('حلقة', 'Episode')}</bdi></b>
      <span className="block text-[12.5px] opacity-80">{L(`الحلقة ${invite.ep}`, `Episode ${invite.ep}`)}</span>
      <button type="button" disabled={busy} onClick={() => run(() => joinParty(chat, me, { work: invite.work, ep: invite.ep, title: invite.title }))} className="mt-2 min-h-11 w-full rounded-xl bg-primary text-[13.5px] font-black text-primary-foreground active:scale-[.98]">{L('انضم', 'Join')}</button>
    </span>
  );
}
