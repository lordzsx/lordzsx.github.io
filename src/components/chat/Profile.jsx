import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ban, Flag, MessageCircle, MoreHorizontal, Phone, Settings, UserMinus, Video } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { at, myLink } from '@/lib/chat/base';
import { startCall } from '@/lib/chat/call';
import { dropFriend, standingWith } from '@/lib/chat/friends';
import { useLive } from '@/lib/chat/live';
import { useMine } from '@/lib/chat/me';
import { loadChats } from './Chats';
import FriendButton from './FriendButton';
import ShareLink from './ShareLink';
import { ActionSheet, Avatar, Busy, Empty, Failed, ReportSheet, iconBtn, plain, say, useText, useTry } from './ui';

export default function Profile({ handle }) {
  const L = useText();
  const me = useMine();
  const navigate = useNavigate();
  const [who, setWho] = useState(undefined);
  const [rel, setRel] = useState(null);
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(null);
  const [run, busy] = useTry();
  const mine = me?.handle === handle;
  const load = useCallback(async () => {
    try {
      const p = await api.profileByHandle(handle);
      if (p && !mine) setRel(await api.relation(p.user_id));
      setWho(p); setFailed(false);
    } catch { setFailed(true); }
  }, [handle, mine]);
  useEffect(() => { load(); }, [load]);
  useLive('alert', () => { if (!mine) load(); });
  if (failed && !who) return <Failed onRetry={load} />;
  if (who === undefined) return <Busy />;
  if (!who) return <Empty title={L('هذا الحساب غير متاح', 'This account is not available')}><Link to={at('/people')} className={plain}>{L('بحث', 'Search')}</Link></Empty>;
  const standing = standingWith(rel);
  const friend = standing === 'friend';
  const chat = () => run(async () => { const id = await api.openChat(who.user_id); await loadChats(); navigate(at(`/${id}`)); });
  const call = (kind) => run(async () => { const id = await api.openChat(who.user_id); await startCall(id, who, kind); });
  const unblock = () => run(async () => { await api.unblock(me.user_id, who.user_id); await load(); loadChats().catch(() => {}); });
  const big = `${plain} min-w-0 flex-1`;
  return (
    <div className="mx-auto max-w-[520px] pt-2">
      <div className="relative flex flex-col items-center text-center">
        {!mine && <button type="button" onClick={() => setMenu(true)} aria-label={L('خيارات', 'Options')} className={`${iconBtn} absolute end-0 top-0`}><MoreHorizontal size={20} /></button>}
        <Avatar person={who} size={104} online={rel?.online} />
        <h2 dir="auto" className="mt-3 max-w-full truncate text-[22px] font-black leading-tight">{who.display_name}</h2>
        <p dir="ltr" className="text-[13.5px] text-muted-foreground">@{who.handle}</p>
        {who.bio && <p dir="auto" className="mt-2 max-w-[42ch] whitespace-pre-wrap break-words text-[14.5px] leading-relaxed">{who.bio}</p>}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {mine ? <Link to={at('/settings')} className={big}><Settings size={17} />{L('تعديل الحساب والخصوصية', 'Edit account and privacy')}</Link>
          : rel.i_blocked ? <button type="button" className={big} disabled={busy} onClick={unblock}>{L('إلغاء الحظر', 'Unblock')}</button> : <>
            {!friend && <FriendButton person={who} standing={standing} onChange={load} className="flex-1" />}
            <button type="button" className={big} disabled={busy} onClick={chat}><MessageCircle size={17} />{L('مراسلة', 'Message')}</button>
            {friend && <><button type="button" onClick={() => call('audio')} className={big}><Phone size={17} />{L('اتصال', 'Call')}</button><button type="button" onClick={() => call('video')} className={big}><Video size={18} />{L('فيديو', 'Video')}</button></>}
          </>}
      </div>
      {mine && <div className="mt-6"><ShareLink link={myLink(me.handle)} name={me.display_name} /></div>}
      {!mine && !friend && !rel.i_blocked && <p className="mt-4 text-center text-[13px] leading-relaxed text-muted-foreground">{L('المكالمات والمشاهدة معا بين الأصدقاء.', 'Calls and watching together are between friends.')}</p>}
      <ActionSheet open={menu} onClose={() => setMenu(false)} title={who.display_name} actions={[
        friend && { Icon: UserMinus, label: L('إلغاء الصداقة', 'Remove friend'), run: () => run(async () => { await dropFriend(me.user_id, who.user_id); await load(); loadChats().catch(() => {}); }) },
        { Icon: Flag, label: L('إبلاغ', 'Report'), run: () => setReporting({ kind: 'user', target: who.user_id }) },
        rel?.i_blocked ? { Icon: Ban, label: L('إلغاء الحظر', 'Unblock'), run: unblock } : { Icon: Ban, label: L('حظر', 'Block'), danger: true, run: () => run(async () => { await api.block(me.user_id, who.user_id); say(L('حُظر الحساب', 'Account blocked')); await load(); loadChats().catch(() => {}); }) },
      ]} />
      <ReportSheet what={reporting} onClose={() => setReporting(null)} />
    </div>
  );
}
