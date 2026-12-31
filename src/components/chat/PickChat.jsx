import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { at } from '@/lib/chat/base';
import { loadChats, useChats } from './Chats';
import { Avatar, Busy, Empty, Sheet, plain, solid, useText, useTry } from './ui';

/** My open chats, one button each. `only` narrows them. */
export default function PickChat({ open, onClose, title, act, done = '', only = (_chat) => true, onPick, children = null, layer = undefined }) {
  const L = useText();
  const navigate = useNavigate();
  const [run, busy] = useTry();
  const [picked, setPicked] = useState([]);
  const chats = useChats();
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (open) { setPicked([]); loadChats().then(() => setFailed(false), () => setFailed(true)); } }, [open]);
  const list = chats?.filter((c) => c.status === 'open' && !c.blocked && only(c)) || (failed ? [] : null);
  return (
    <Sheet open={open} onClose={onClose} title={title} layer={layer}>
      <div className="overflow-y-auto px-5 pb-5">
        {children}
        {!list ? <Busy /> : !list.length ? <Empty title={L('لا أصدقاء هنا بعد', 'No friends here yet')}><button type="button" className={solid} onClick={() => { onClose(); navigate(at('/people')); }}>{L('إضافة أصدقاء', 'Add friends')}</button></Empty>
          : list.map((c) => { const was = picked.includes(c.id); return (
            <div key={c.id} className="flex min-h-[62px] items-center gap-3">
              <Avatar person={c.other} size={44} online={c.online} />
              <span dir="auto" className="min-w-0 flex-1 truncate text-start text-[14.5px] font-black">{c.other.display_name}</span>
              <button type="button" disabled={busy || was} className={was ? plain : solid} onClick={() => run(async () => { await onPick(c); setPicked((s) => [...s, c.id]); })}>{was ? done || act : act}</button>
            </div>); })}
      </div>
    </Sheet>
  );
}
