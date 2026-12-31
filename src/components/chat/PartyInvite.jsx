import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PlayerSheet from '@/components/player/Sheet';
import { at } from '@/lib/chat/base';
import { useMine } from '@/lib/chat/me';
import { joinParty, sendInvite, useParty } from '@/lib/chat/party';
import { loadChats, useChats } from './Chats';
import { PartyPanel } from './PartyLayer';
import { Avatar, Busy, solid, useText, useTry } from './ui';

/** From the player: choose who watches this episode with me. */
export default function PartyInvite({ open, onClose, side, what }) {
  const L = useText();
  const me = useMine();
  const navigate = useNavigate();
  const party = useParty();
  const chats = useChats();
  const [failed, setFailed] = useState(false);
  const [run, busy] = useTry();
  useEffect(() => { if (open && me) loadChats().then(() => setFailed(false), () => setFailed(true)); }, [open, !!me]);
  const list = chats?.filter((c) => c.status === 'open' && !c.blocked && (c.group || c.friend));
  const pick = (c) => run(async () => { await joinParty(c.id, me, what); onClose(); await sendInvite(c.id, what); });
  const toChats = (path) => { onClose(); setTimeout(() => navigate(at(path)), 0); };
  return (
    <PlayerSheet open={open} onClose={onClose} side={side} dir={L.dir} closeLabel={L('إغلاق', 'Close')} title={L('شاهد مع أصدقائك', 'Watch with friends')} hint={what.title}>
      {party.on ? <PartyPanel onClose={onClose} /> : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-3 font-cairo">
          <p className="mb-2 text-[13px] leading-relaxed text-white/70">{L('اختر محادثة. التشغيل والإيقاف والتقديم يتم عندكم معا.', 'Choose a chat. Play, pause and skipping happen for all of you together.')}</p>
          {me === null || (list && !list.length) ? (
            <div className="py-8 text-center"><p className="mb-4 text-[14px]">{L('أضف صديقا أولا', 'Add a friend first')}</p><button type="button" className={solid} onClick={() => toChats(me ? '/people' : '')}>{L('إضافة أصدقاء', 'Add friends')}</button></div>
          ) : !list ? (failed ? <p className="py-8 text-center text-[14px]">{L('تعذر التحميل، أعد المحاولة', 'Could not load, try again')}</p> : <Busy />)
            : list.map((c) => (
              <div key={c.id} className="flex min-h-[60px] items-center gap-3">
                <Avatar person={c.other} size={42} online={c.online} />
                <span dir="auto" className="min-w-0 flex-1 truncate text-start text-[14.5px] font-black">{c.other.display_name}</span>
                <button type="button" disabled={busy} onClick={() => pick(c)} className={solid}>{L('ادعُ', 'Invite')}</button>
              </div>))}
        </div>
      )}
    </PlayerSheet>
  );
}
