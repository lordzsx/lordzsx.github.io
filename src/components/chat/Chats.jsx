import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { at } from '@/lib/chat/base';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MessageCircle, UserPlus, Users } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { useLive } from '@/lib/chat/live';
import { useMine } from '@/lib/chat/me';
import { readInvite } from '@/lib/chat/partySync';
import { formatRelativeTime } from '@/lib/relativeTime';
import NewGroup from './NewGroup';
import { Avatar, Busy, Empty, Failed, solid, useText } from './ui';

// The list outlives the page, so coming back shows it at once.
let list = null;
let entered = false; // rows walk in once, not on every visit
const subs = new Set();
const setList = (next) => { list = next; subs.forEach((f) => f()); };
export const useChats = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => list);
export async function loadChats() { const rows = await api.chatList(); setList(rows); return rows; }
export const forgetChats = () => setList(null);

export function lastLine(last, mine, L) {
  if (!last) return L('ابدأ المحادثة', 'Say hello');
  if (last.deleted) return L('رسالة محذوفة', 'Deleted message');
  const what = { image: L('صورة', 'Photo'), video: L('مقطع', 'Clip'), audio: L('رسالة صوتية', 'Voice message'), file: L('ملف', 'File'), work: last.media?.title || L('عمل', 'Title') }[last.kind];
  if (last.kind === 'call') return last.media?.status === 'ended' ? L('مكالمة', 'Call') : mine ? L('لم يُجب على مكالمتك', 'No answer') : L('مكالمة فائتة', 'Missed call');
  return `${mine ? L('أنت: ', 'You: ') : last.from ? `${last.from}: ` : ''}${what || (readInvite(last.body) ? L('دعوة للمشاهدة معا', 'Invitation to watch together') : last.body) || ''}`;
}

export default function Chats({ active = '' }) {
  const [grouping, setGrouping] = useState(false);
  const L = useText();
  const me = useMine();
  const chats = useChats();
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { loadChats().then(() => setFailed(false), () => setFailed(true)); }, []);
  useEffect(load, [load]);
  const first = !entered;
  useEffect(() => { if (chats) entered = true; }, [chats]);
  useLive('message', load); useLive('unsent', load); useLive('chat', load); useLive('read_self', load); useLive('resync', load);
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000); return () => clearInterval(t); }, [load]);
  if (!chats) return failed ? <Failed onRetry={load} /> : <Busy />;
  if (!chats.length) {
    return (
      <Empty Icon={MessageCircle} title={L('لا محادثات بعد', 'No chats yet')} note={L('أضف صديقا بالاسم أو أرسل له رابطك.', 'Add a friend by name, or send them your link.')}>
        <Link to={at('/people')} className={solid}><UserPlus size={16} />{L('إضافة أصدقاء', 'Add friends')}</Link>
      </Empty>
    );
  }
  const asks = chats.filter((c) => c.status === 'request' && !c.mine);
  const rest = chats.filter((c) => !asks.includes(c));
  const row = (c, i) => (
    <motion.li key={c.id} layout="position" initial={first ? { opacity: 0, y: 22 } : false} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 34, delay: first ? Math.min(i, 9) * 0.035 : 0 }}>
      <Link to={at(`/${c.id}`)} replace={!!active} aria-current={active === c.id ? 'page' : undefined} className={`flex min-h-[72px] items-center gap-3 rounded-2xl px-2 py-2 ${active === c.id ? 'bg-ink/[0.1]' : 'hover:bg-ink/[0.05] active:bg-ink/[0.08]'}`}>
        <Avatar person={c.other} size={52} online={c.online} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span dir="auto" className="min-w-0 flex-1 truncate text-start text-[15px] font-black text-foreground">{c.other.display_name}</span>
            {c.last_at && <time className="shrink-0 text-[11.5px] text-muted-foreground">{formatRelativeTime(c.last_at, L.lang)}</time>}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span dir="auto" className={`min-w-0 flex-1 truncate text-start text-[13px] ${c.unread ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>{lastLine(c.last, c.last?.sender_id === me?.user_id, L)}</span>
            {c.unread > 0 && <span key={c.unread} aria-label={L(`${c.unread} غير مقروءة`, `${c.unread} unread`)} className="chat-react grid h-[21px] min-w-[21px] place-items-center rounded-full bg-primary px-1.5 text-[11.5px] font-black text-primary-foreground">{c.unread > 99 ? '99+' : c.unread}</span>}
          </span>
        </span>
      </Link>
    </motion.li>
  );
  return (
    <>
      {asks.length > 0 && <section className="mb-4"><h2 className="mb-1 px-2 text-[13px] font-black text-primary">{L('طلبات مراسلة', 'Message requests')}</h2><ul>{asks.map(row)}</ul></section>}
      <ul>{rest.map(row)}</ul>
      <button type="button" onClick={() => setGrouping(true)} className="mt-1 flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-2 text-start text-[14.5px] font-bold text-muted-foreground hover:bg-ink/[0.05]"><span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-ink/[0.07]"><Users size={21} /></span>{L('مجموعة جديدة', 'New group')}</button>
      <NewGroup open={grouping} onClose={() => setGrouping(false)} />
    </>
  );
}
