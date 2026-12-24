import { useCallback, useEffect, useState } from 'react';
import { at } from '@/lib/social/base';
import { Link, useNavigate } from 'react-router-dom';
import { Ban, Clapperboard, Flag, Lock, MessageCircle, MoreHorizontal, Phone, Settings, UserMinus, Video } from 'lucide-react';
import * as api from '@/lib/social/api';
import { useMine } from '@/lib/social/me';
import { startCall } from '@/lib/social/call';
import { useLive } from '@/lib/social/live';
import { shortNumber } from '@/lib/social/format';
import { loadChats } from './Chats';
import { FollowButton } from './People';
import { End, forgetPosts, useFeed } from './Posts';
import { ReelTile, Saved, VideoCard } from './Clips';
import { ActionSheet, Avatar, Busy, Empty, Failed, PersonRow, ReportSheet, Sheet, Tabs, iconBtn, plain, say, solid, useFile, useText, useTry } from './ui';

export default function Profile({ handle }) {
  const L = useText();
  const me = useMine();
  const navigate = useNavigate();
  const [who, setWho] = useState(undefined);
  const [rel, setRel] = useState(null);
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [list, setList] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [tab, setTab] = useState('post');
  const [run, busy] = useTry();
  const mine = me?.handle === handle;
  const load = useCallback(async () => {
    try {
      const p = await api.profileByHandle(handle);
      setWho(p); setFailed(false);
      if (p && !mine) setRel(await api.relation(p.user_id));
    } catch { setFailed(true); }
  }, [handle, mine]);
  useEffect(() => { load(); }, [load]);
  useLive('alert', () => { if (!mine) load(); });
  if (failed && !who) return <Failed onRetry={load} />;
  if (who === undefined || (!mine && who && !rel)) return <Busy />;
  if (!who) return <Empty title={L('هذا الحساب غير متاح', 'This account is not available')}><Link to={at('/people')} className={plain}>{L('بحث', 'Search')}</Link></Empty>;
  const friend = rel?.i_follow === 'accepted' && rel?.follows_me === 'accepted';
  const chat = () => run(async () => { const id = await api.openChat(who.user_id); await loadChats(); navigate(at(`/chat/${id}`)); });
  const call = (kind) => run(async () => { const id = await api.openChat(who.user_id); await startCall(id, who, kind); });
  const unblock = () => run(async () => { await api.unblock(me.user_id, who.user_id); forgetPosts(); await load(); loadChats().catch(() => {}); });
  const seesPosts = mine || rel.can_view;
  return (
    <div className="mx-auto max-w-[620px]">
      <div className="flex items-center gap-4">
        <Avatar person={who} size={86} online={rel?.online} />
        <div className="min-w-0 flex-1">
          <h2 dir="auto" className="truncate text-start text-[21px] font-black leading-tight">{who.display_name}</h2>
          <p className="flex items-center gap-1.5 text-[13.5px] text-muted-foreground"><span dir="ltr">@{who.handle}</span>{who.is_private && <Lock size={13} aria-label={L('حساب خاص', 'Private account')} />}</p>
          {rel?.follows_me === 'accepted' && <p className="text-[12.5px] text-primary">{friend ? L('صديقك', 'Your friend') : L('يتابعك', 'Follows you')}</p>}
        </div>
        {!mine && <button type="button" onClick={() => setMenu(true)} aria-label={L('خيارات', 'Options')} className={iconBtn}><MoreHorizontal size={20} /></button>}
      </div>
      {who.bio && <p dir="auto" className="mt-3 whitespace-pre-wrap break-words text-start text-[14.5px] leading-relaxed">{who.bio}</p>}
      <div className="mt-3 flex gap-1">
        {[['posts', L('منشور', 'posts'), who.posts], ['followers', L('متابع', 'followers'), who.followers], ['following', L('يتابع', 'following'), who.following]].map(([id, text, n]) => (
          <button key={id} type="button" disabled={id === 'posts' || !seesPosts} onClick={() => setList(id)} className="flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-[13.5px] text-muted-foreground first:ps-0"><b className="text-[16px] font-black tabular-nums text-foreground">{shortNumber(n)}</b>{text}</button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        {mine ? <Link to={at('/settings')} className={`${plain} flex-1`}><Settings size={17} />{L('تعديل الحساب والخصوصية', 'Edit account and privacy')}</Link>
          : rel.i_blocked ? <button type="button" className={`${plain} flex-1`} disabled={busy} onClick={unblock}>{L('إلغاء الحظر', 'Unblock')}</button> : <>
            <FollowButton person={who} status={rel.i_follow} onChange={() => { forgetPosts(); load(); }} className="flex-1" />
            <button type="button" className={`${plain} flex-1`} disabled={busy} onClick={chat}><MessageCircle size={17} />{L('مراسلة', 'Message')}</button>
            {friend && <><button type="button" onClick={() => call('audio')} aria-label={L('اتصال صوتي', 'Voice call')} className={`${plain} !px-3.5`}><Phone size={17} /></button><button type="button" onClick={() => call('video')} aria-label={L('اتصال فيديو', 'Video call')} className={`${plain} !px-3.5`}><Video size={18} /></button></>}
          </>}
      </div>
      {rel?.follows_me === 'pending' && <div className="mt-3 flex items-center gap-3 rounded-2xl bg-ink/[0.06] p-3"><p className="flex-1 text-[13.5px] font-bold">{L('يريد متابعتك', 'Wants to follow you')}</p><button type="button" className={solid} onClick={() => run(async () => { await api.accept(who.user_id); load(); })}>{L('قبول', 'Accept')}</button><button type="button" className={plain} onClick={() => run(async () => { await api.removeFollower(me.user_id, who.user_id); load(); })}>{L('رفض', 'Decline')}</button></div>}
      <div className="mt-5">
        {rel?.i_blocked ? null : !seesPosts ? <Empty Icon={Lock} title={L('هذا الحساب خاص', 'This account is private')} note={L('أضفه لترى منشوراته بعد أن يقبل.', 'Add them to see their posts once they accept.')} /> : <>
          <Tabs label={L('المحتوى', 'Content')} value={tab} onChange={setTab} items={[{ id: 'post', text: L('المنشورات', 'Posts') }, { id: 'reel', text: L('ريلز', 'Reels') }, { id: 'video', text: L('فيديو', 'Videos') }, ...(mine ? [{ id: 'saved', text: L('المحفوظة', 'Saved') }] : [])]} />
          {tab === 'saved' ? <Saved /> : <Grid key={tab} author={who.user_id} kind={tab} mine={mine} />}
        </>}
      </div>
      <PeopleSheet who={who} side={list} mine={mine} onClose={() => setList(null)} onChange={load} />
      <ActionSheet open={menu} onClose={() => setMenu(false)} title={who.display_name} actions={[
        rel?.follows_me === 'accepted' && { Icon: UserMinus, label: L('إزالة من متابعيك', 'Remove from your followers'), run: () => run(async () => { await api.removeFollower(me.user_id, who.user_id); load(); }) },
        { Icon: Flag, label: L('إبلاغ', 'Report'), run: () => setReporting({ kind: 'user', target: who.user_id }) },
        rel?.i_blocked ? { Icon: Ban, label: L('إلغاء الحظر', 'Unblock'), run: unblock } : { Icon: Ban, label: L('حظر', 'Block'), danger: true, run: () => run(async () => { await api.block(me.user_id, who.user_id); forgetPosts(); say(L('حُظر الحساب', 'Account blocked')); await load(); loadChats().catch(() => {}); }) },
      ]} />
      <ReportSheet what={reporting} onClose={() => setReporting(null)} />
    </div>
  );
}

function Grid({ author, kind, mine }) {
  const L = useText();
  const f = useFeed({ scope: author, kind });
  if (!f.items) return f.failed ? <Failed onRetry={() => f.reload()} /> : <Busy />;
  if (!f.items.length) return <Empty title={L('لا شيء هنا بعد', 'Nothing here yet')}>{mine && <Link to={at('/feed')} className={plain}>{L('انشر الآن', 'Post now')}</Link>}</Empty>;
  if (kind === 'video') return <><div className="mt-3 space-y-3">{f.items.map((p) => <VideoCard key={p.id} post={p} small />)}</div><End on={f.more} onReach={f.next} /></>;
  return <><ul className="mt-2 grid grid-cols-3 gap-1">{f.items.map((p) => <Tile key={p.id} post={p} L={L} />)}</ul><End on={f.more} onReach={f.next} /></>;
}
function Tile({ post, L }) {
  if (post.kind === 'reel') return <li><ReelTile post={post} by={`?by=${post.author_id}`} /></li>;
  return <PostTile post={post} L={L} />;
}
function PostTile({ post, L }) {
  const m = post.media?.[0];
  const [url] = useFile(m ? m.poster || m.path : null);
  return (
    <li><Link to={at(`/post/${post.id}`)} aria-label={post.body?.slice(0, 60) || L('منشور', 'Post')} className="relative block aspect-square overflow-hidden rounded-xl bg-ink/[0.06]">
      {m ? url && <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <span dir="auto" className="line-clamp-5 block p-2.5 text-start text-[13px] leading-relaxed">{post.body}</span>}
      {m?.type === 'video' && <span className="absolute bottom-1.5 start-1.5 text-white drop-shadow"><Clapperboard size={15} /></span>}
    </Link></li>
  );
}
function PeopleSheet({ who, side, mine, onClose, onChange }) {
  const L = useText();
  const me = useMine();
  const [rows, setRows] = useState(null);
  const [run] = useTry();
  useEffect(() => { setRows(null); if (side) api.people(who.user_id, side).then(setRows, () => setRows([])); }, [side, who.user_id]);
  const drop = (p) => run(async () => { await (side === 'followers' ? api.removeFollower(me.user_id, p.user_id) : api.unfollow(me.user_id, p.user_id)); setRows((r) => r.filter((x) => x !== p)); onChange(); });
  return (
    <Sheet open={!!side} onClose={onClose} title={side === 'followers' ? L('المتابعون', 'Followers') : L('يتابعهم', 'Following')} tall>
      <div className="overflow-y-auto px-5 pb-5">{!rows ? <Busy /> : !rows.length ? <Empty title={L('لا أحد بعد', 'Nobody yet')} /> : rows.map((p) => <PersonRow key={p.user_id} person={p} onOpen={onClose}>{mine && <button type="button" className={plain} onClick={() => drop(p)}>{side === 'followers' ? L('إزالة', 'Remove') : L('إلغاء المتابعة', 'Unfollow')}</button>}</PersonRow>)}</div>
    </Sheet>
  );
}
