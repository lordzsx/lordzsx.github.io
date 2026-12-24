import { useEffect, useRef, useState } from 'react';
import { at, net } from '@/lib/social/base';
import { Search, UserPlus, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as api from '@/lib/social/api';
import { useMine } from '@/lib/social/me';
import { Busy, Empty, Failed, PersonRow, Sheet, field, plain, solid, useText, useTry } from './ui';

/** Follow, waiting, following: one button that knows where we stand. */
export function FollowButton({ person, status, onChange, className = '' }) {
  const L = useText();
  const me = useMine();
  const [run, busy] = useTry();
  const press = () => run(async () => {
    if (status) { await api.unfollow(me.user_id, person.user_id); onChange(null); } else onChange(await api.follow(person.user_id));
  });
  const text = status === 'accepted' ? L('تتابعه', 'Following') : status === 'pending' ? L('بانتظار القبول', 'Requested') : L('إضافة', 'Add');
  return <button type="button" disabled={busy} onClick={press} className={`${status ? plain : solid} shrink-0 ${className}`}>{!status && <UserPlus size={16} />}{text}</button>;
}

export default function People() {
  const L = useText();
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);
  const ask = q.trim().replace(/^@/, '');
  useEffect(() => {
    if (ask.length < 2) { setFound(null); setFailed(false); return undefined; }
    let live = true;
    const t = setTimeout(async () => {
      try {
        const rows = await api.search(ask);
        const known = await Promise.all(rows.map((p) => api.relation(p.user_id)));
        if (live) { setFound(rows.map((p, i) => ({ ...p, status: known[i]?.i_follow || null }))); setFailed(false); }
      } catch { if (live) setFailed(true); }
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [ask, again]);
  return (
    <div className="mx-auto max-w-[620px]">
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-ink/50" />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search" placeholder={L('ابحث بالاسم أو المعرّف', 'Search by name or handle')} aria-label={L('ابحث عن أشخاص', 'Search for people')} className={`${field} h-12 ps-11 pe-11`} />
        {q && <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} aria-label={L('مسح', 'Clear')} className="absolute inset-y-0 end-0 grid w-11 place-items-center text-ink/60"><X size={17} /></button>}
      </div>
      <div className="mt-3">
        {failed ? <Failed onRetry={() => setAgain((n) => n + 1)} />
          : ask.length < 2 ? <Empty Icon={Search} title={L('من تبحث عنه؟', 'Who are you looking for?')} note={L(`اكتب حرفين على الأقل. يظهر هنا من أنشأ حسابًا في ${net(L)}.`, `Type at least two letters. People appear here once they set up a ${net(L)} account.`)} />
          : !found ? <Busy />
          : !found.length ? <Empty title={L('لا يوجد أحد بهذا الاسم', 'Nobody by that name')} note={L(`ربما لم ينشئ حسابه في ${net(L)} بعد.`, `They may not have set up a ${net(L)} account yet.`)} />
          : found.map((p) => (
            <PersonRow key={p.user_id} person={p}>
              <FollowButton person={p} status={p.status} onChange={(status) => setFound((all) => all.map((x) => (x.user_id === p.user_id ? { ...x, status } : x)))} />
            </PersonRow>
          ))}
      </div>
    </div>
  );
}

/** Pick one of my chats to share a post, or a work of My Zord, into. */
export function ShareSheet({ post, work, onClose, children }) {
  const L = useText();
  const [run, busy] = useTry();
  const [list, setList] = useState(null);
  const [sent, setSent] = useState([]);
  const navigate = useNavigate();
  const what = post || work;
  useEffect(() => { if (what) { setSent([]); api.chatList().then((all) => setList(all.filter((c) => c.status === 'open' && !c.blocked)), () => setList([])); } }, [what]);
  const share = (c) => run(async () => { await api.send({ id: crypto.randomUUID(), chat_id: c.id, kind: post ? 'post' : 'work', media: post ? { post_id: post.id } : work }); setSent((s) => [...s, c.id]); });
  return (
    <Sheet open={!!what} onClose={onClose} title={L('إرسال إلى', 'Send to')}>
      <div className="overflow-y-auto px-5 pb-5">
        {children}
        {!list ? <Busy /> : !list.length ? <Empty title={L('لا محادثات بعد', 'No chats yet')}><button type="button" className={solid} onClick={() => { onClose(); navigate(at('/people')); }}>{L('ابحث عن أصدقاء', 'Find friends')}</button></Empty>
          : list.map((c) => <PersonRow key={c.id} person={c.other} onOpen={onClose}><button type="button" disabled={busy || sent.includes(c.id)} onClick={() => share(c)} className={sent.includes(c.id) ? plain : solid}>{sent.includes(c.id) ? L('أُرسل', 'Sent') : L('إرسال', 'Send')}</button></PersonRow>)}
      </div>
    </Sheet>
  );
}
