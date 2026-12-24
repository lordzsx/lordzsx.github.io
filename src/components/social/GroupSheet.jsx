import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import * as api from '@/lib/social/api';
import { useMine } from '@/lib/social/me';
import { enterToSend } from '@/lib/enterToSend';
import { PickFriends } from './NewGroup';
import { Busy, PersonRow, Sheet, field, plain, solid, useText, useTry } from './ui';

/** Who is in a group; its owner also renames it, adds and removes. */
export default function GroupSheet({ open, chat, people, onClose }) {
  const L = useText();
  const me = useMine();
  const [name, setName] = useState(chat.other.display_name);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState([]);
  const [run, busy] = useTry();
  useEffect(() => { if (open) { setName(chat.other.display_name); setAdding(false); setPicked([]); } }, [open, chat.other.display_name]);
  const rename = () => { if (name.trim()) run(() => api.setGroup(chat.id, 'rename', { name: name.trim() })); };
  const add = () => run(async () => { for (const user of picked) await api.setGroup(chat.id, 'add', { user }); setAdding(false); setPicked([]); });
  return (
    <Sheet open={open} onClose={onClose} title={adding ? L('إضافة أصدقاء', 'Add friends') : chat.other.display_name} tall>
      {adding ? <>
        <div className="min-h-0 flex-1 overflow-y-auto px-5"><PickFriends picked={picked} onPick={setPicked} skip={people} /></div>
        <div className="flex gap-2 px-5 py-3"><button type="button" className={plain} onClick={() => setAdding(false)}>{L('رجوع', 'Back')}</button><button type="button" disabled={!picked.length || busy} onClick={add} className={`${solid} flex-1`}>{L('إضافة', 'Add')}</button></div>
      </> : (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
          {chat.mine && <div className="mb-3 space-y-2">
            <div className="flex gap-2"><input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={enterToSend(rename)} maxLength={60} dir="auto" aria-label={L('اسم المجموعة', 'Group name')} className={`${field} h-11`} />{name.trim() !== chat.other.display_name && <button type="button" onClick={rename} disabled={busy} className={solid}>{L('حفظ', 'Save')}</button>}</div>
            <button type="button" onClick={() => setAdding(true)} className={`${plain} w-full`}><UserPlus size={17} />{L('إضافة أصدقاء', 'Add friends')}</button>
          </div>}
          {!people ? <Busy /> : [...people.values()].map((p) => (
            <PersonRow key={p.user_id} person={p} onOpen={onClose}>
              {p.owner ? <span className="text-[12.5px] font-bold text-muted-foreground">{L('المنشئ', 'Owner')}</span>
                : chat.mine && p.user_id !== me.user_id && <button type="button" disabled={busy} className={plain} onClick={() => run(() => api.setGroup(chat.id, 'remove', { user: p.user_id }))}>{L('إزالة', 'Remove')}</button>}
            </PersonRow>
          ))}
          <p className="mt-3 text-[12.5px] leading-relaxed text-muted-foreground">{L('من ينضم يرى الرسائل الجديدة فقط، لا القديمة.', 'New members only see messages sent after they join.')}</p>
        </div>
      )}
    </Sheet>
  );
}
