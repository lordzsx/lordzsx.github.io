import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as api from '@/lib/chat/api';
import { at, myLink } from '@/lib/chat/base';
import { loadFriends, standingWith, useFriends } from '@/lib/chat/friends';
import { useLive } from '@/lib/chat/live';
import { useMine } from '@/lib/chat/me';
import { loadChats } from './Chats';
import FriendButton from './FriendButton';
import ShareLink from './ShareLink';
import { Busy, Empty, Failed, PersonRow, field, iconBtn, useText, useTry } from './ui';

export default function People() {
  const L = useText();
  const me = useMine();
  const navigate = useNavigate();
  const [run] = useTry();
  const friends = useFriends();
  const [lost, setLost] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const input = useRef(null);
  const load = useCallback(() => loadFriends(me.user_id).then(() => setLost(false), () => setLost(true)), [me.user_id]);
  useEffect(() => { load(); }, [load]);
  useLive('alert', () => { load(); setAgain((n) => n + 1); });
  const ask = q.trim().replace(/^@/, '');
  useEffect(() => {
    if (ask.length < 2) { setFound(null); setFailed(false); return undefined; }
    let live = true;
    const t = setTimeout(async () => {
      try {
        const rows = (await api.search(ask)).filter((p) => p.user_id !== me.user_id);
        const known = await Promise.all(rows.map((p) => api.relation(p.user_id)));
        if (live) { setFound(rows.map((p, i) => ({ ...p, standing: standingWith(known[i]) }))); setFailed(false); }
      } catch { if (live) setFailed(true); }
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [ask, again, me.user_id]);
  const talk = (p) => run(async () => { const id = await api.openChat(p.user_id); await loadChats(); navigate(at(`/${id}`)); });
  const write = (p) => <button type="button" onClick={() => talk(p)} aria-label={L(`مراسلة ${p.display_name}`, `Message ${p.display_name}`)} className={`${iconBtn} bg-ink/[0.07]`}><MessageCircle size={19} /></button>;
  return (
    <div className="mx-auto max-w-[620px]">
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-ink/50" />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} type="text" inputMode="search" enterKeyHint="search" placeholder={L('ابحث بالاسم أو المعرّف', 'Search by name or handle')} aria-label={L('ابحث عن أشخاص', 'Search for people')} className={`${field} h-12 ps-11 pe-11`} />
        {q && <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} aria-label={L('مسح', 'Clear')} className="absolute inset-y-0 end-0 grid w-11 place-items-center text-ink/60"><X size={17} /></button>}
      </div>
      <div className="mt-4">
        {ask.length >= 2 ? (
          failed ? <Failed onRetry={() => setAgain((n) => n + 1)} />
            : !found ? <Busy />
            : !found.length ? <Empty title={L('لا يوجد أحد بهذا الاسم', 'Nobody by that name')} note={L('ربما لم يفتح المحادثات بعد. أرسل له رابطك.', 'They may not have opened chats yet. Send them your link.')} />
            : found.map((p) => (
              <PersonRow key={p.user_id} person={p}>{p.standing === 'friend' && write(p)}<FriendButton person={p} standing={p.standing} onChange={() => setAgain((n) => n + 1)} /></PersonRow>
            ))
        ) : (
          <div className="space-y-6">
            {friends?.asks.length > 0 && <Part title={L('يريدون إضافتك', 'Want to add you')}>{friends.asks.map((p) => <PersonRow key={p.user_id} person={p}><FriendButton person={p} standing="asks" /></PersonRow>)}</Part>}
            <Part title={L('أصدقاؤك', 'Your friends')}>
              {!friends ? (lost ? <Failed onRetry={load} /> : <Busy className="py-8" />)
                : friends.friends.length ? friends.friends.map((p) => <PersonRow key={p.user_id} person={p}>{write(p)}</PersonRow>)
                : <p className="py-3 text-[13.5px] leading-relaxed text-muted-foreground">{L('لا أحد بعد. ابحث عن شخص بالاسم، أو أرسل رابطك لمن تعرف.', 'Nobody yet. Search for someone by name, or send your link to people you know.')}</p>}
            </Part>
            {friends?.asked.length > 0 && <Part title={L('بانتظار موافقتهم', 'Waiting for their answer')}>{friends.asked.map((p) => <PersonRow key={p.user_id} person={p}><FriendButton person={p} standing="asked" /></PersonRow>)}</Part>}
            <ShareLink link={myLink(me.handle)} name={me.display_name} />
          </div>
        )}
      </div>
    </div>
  );
}
const Part = ({ title, children }) => <section><h2 className="mb-1 text-[14px] font-black text-muted-foreground">{title}</h2>{children}</section>;
