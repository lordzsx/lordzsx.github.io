import { Check, Clock, UserPlus, X } from 'lucide-react';
import { addFriend, dropFriend } from '@/lib/chat/friends';
import { useMine } from '@/lib/chat/me';
import { plain, solid, useText, useTry } from './ui';

/** Add, waiting, answer, friends: one place that knows where we stand. */
export default function FriendButton({ person, standing, onChange = undefined, className = '' }) {
  const L = useText();
  const me = useMine();
  const [run, busy] = useTry();
  const add = () => run(async () => { await addFriend(person.user_id); await onChange?.(); });
  const drop = () => run(async () => { await dropFriend(me.user_id, person.user_id); await onChange?.(); });
  if (standing === 'friend') return <span className={`inline-flex min-h-11 items-center justify-center gap-1.5 px-2 text-[13px] font-bold text-primary ${className}`}><Check size={16} />{L('صديق', 'Friend')}</span>;
  if (standing === 'asked') return <button type="button" disabled={busy} onClick={drop} aria-label={L('بانتظار الموافقة، اضغط للإلغاء', 'Waiting for an answer, press to cancel')} className={`${plain} shrink-0 ${className}`}><Clock size={16} />{L('أُرسل الطلب', 'Requested')}</button>;
  if (standing === 'asks') {
    return (
      <span className={`flex shrink-0 gap-2 ${className}`}>
        <button type="button" disabled={busy} onClick={add} className={`${solid} flex-1`}><Check size={16} />{L('قبول', 'Accept')}</button>
        <button type="button" disabled={busy} onClick={drop} aria-label={L('رفض', 'Decline')} className={`${plain} !px-3`}><X size={17} /></button>
      </span>
    );
  }
  return <button type="button" disabled={busy} onClick={add} className={`${solid} shrink-0 ${className}`}><UserPlus size={16} />{L('إضافة', 'Add')}</button>;
}
