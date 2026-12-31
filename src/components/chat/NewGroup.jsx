import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { at } from '@/lib/chat/base';
import * as api from '@/lib/chat/api';
import { useMine } from '@/lib/chat/me';
import { loadFriends, useFriends } from '@/lib/chat/friends';
import { enterToSend } from '@/lib/enterToSend';
import { loadChats } from './Chats';
import { Avatar, Busy, Empty, Sheet, field, solid, useText, useTry } from './ui';

/** My friends, with ticks. `skip` hides those already in. */
export function PickFriends({ picked, onPick, skip = undefined }) {
  const L = useText();
  const me = useMine();
  const rows = useFriends()?.friends;
  useEffect(() => { loadFriends(me.user_id).catch(() => {}); }, [me.user_id]);
  const list = rows?.filter((p) => !skip?.has(p.user_id));
  if (!list) return <Busy />;
  if (!list.length) return <Empty title={L('لا أصدقاء لإضافتهم', 'No friends to add')} note={L('أضف أصدقاء أولا من صفحة الأصدقاء.', 'Add friends first, from the friends page.')} />;
  return <ul>{list.map((p) => { const on = picked.includes(p.user_id); return (
    <li key={p.user_id}><button type="button" role="checkbox" aria-checked={on} onClick={() => onPick(on ? picked.filter((x) => x !== p.user_id) : [...picked, p.user_id])} className="flex min-h-[60px] w-full items-center gap-3 text-start">
      <Avatar person={p} size={44} /><span dir="auto" className="min-w-0 flex-1 truncate text-start text-[14.5px] font-black">{p.display_name}</span>
      <span className={`grid h-7 w-7 place-items-center rounded-full ${on ? 'bg-primary text-primary-foreground' : 'border-2 border-ink/25'}`}>{on && <Check size={16} strokeWidth={3} />}</span>
    </button></li>); })}</ul>;
}

export default function NewGroup({ open, onClose }) {
  const L = useText();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState([]);
  const [run, busy] = useTry();
  useEffect(() => { if (open) { setName(''); setPicked([]); } }, [open]);
  const ready = name.trim() && picked.length > 0 && !busy;
  const make = () => { if (ready) run(async () => { const id = await api.createGroup(name.trim(), picked); await loadChats(); onClose(); navigate(at(`/${id}`)); }); };
  return (
    <Sheet open={open} onClose={onClose} title={L('مجموعة جديدة', 'New group')} tall>
      <div className="px-5 pb-2"><input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={enterToSend(make)} maxLength={60} dir="auto" placeholder={L('اسم المجموعة', 'Group name')} aria-label={L('اسم المجموعة', 'Group name')} className={`${field} h-12`} /></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5">{open && <PickFriends picked={picked} onPick={setPicked} />}</div>
      <div className="px-5 py-3"><button type="button" disabled={!ready} onClick={make} className={`${solid} h-12 w-full`}>{picked.length ? L(`إنشاء مع ${picked.length}`, `Create with ${picked.length}`) : L('اختر أصدقاء', 'Choose friends')}</button></div>
    </Sheet>
  );
}
