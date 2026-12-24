import { useCallback, useEffect, useState } from 'react';
import { at } from '@/lib/social/base';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import * as api from '@/lib/social/api';
import { refreshBadge, useLive } from '@/lib/social/live';
import { useMine } from '@/lib/social/me';
import { formatRelativeTime } from '@/lib/relativeTime';
import { Avatar, Busy, Empty, Failed, PersonRow, plain, solid, useText, useTry } from './ui';

export default function Alerts() {
  const L = useText();
  const me = useMine();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [run] = useTry();
  const load = useCallback(async () => {
    try {
      const [rows, asks] = await Promise.all([api.alerts(), api.requests(me.user_id)]);
      setData({ rows: rows.filter((r) => r.type !== 'request' && r.actor), asks }); setFailed(false);
      if (rows.some((r) => !r.read_at)) { await api.readAlerts(); refreshBadge(0); }
    } catch { setFailed(true); }
  }, [me.user_id]);
  useEffect(() => { load(); }, [load]);
  useLive('alert', load); useLive('resync', load);
  if (!data) return failed ? <Failed onRetry={load} /> : <Busy />;
  const answer = (p, yes) => run(async () => { await (yes ? api.accept(p.user_id) : api.removeFollower(me.user_id, p.user_id)); setData((d) => ({ ...d, asks: d.asks.filter((x) => x.user_id !== p.user_id) })); refreshBadge(); });
  const text = { follow: L('بدأ متابعتك', 'started following you'), accepted: L('قبل طلب متابعتك', 'accepted your request'), like: L('أعجبه منشورك', 'liked your post'), comment: L('علّق على منشورك', 'commented on your post') };
  return (
    <div className="mx-auto max-w-[620px]">
      {data.asks.length > 0 && <section className="mb-5"><h2 className="mb-1 text-[14px] font-black text-primary">{L('طلبات المتابعة', 'Follow requests')}</h2>
        {data.asks.map((p) => <PersonRow key={p.user_id} person={p}><button type="button" className={solid} onClick={() => answer(p, true)}>{L('قبول', 'Accept')}</button><button type="button" className={plain} onClick={() => answer(p, false)}>{L('رفض', 'Decline')}</button></PersonRow>)}</section>}
      {!data.rows.length && !data.asks.length && <Empty Icon={Bell} title={L('لا تنبيهات بعد', 'No alerts yet')} note={L('المتابعات والإعجابات والتعليقات تظهر هنا.', 'Follows, likes and comments show up here.')} />}
      <ul>{data.rows.map((a) => (
        <li key={a.id}><Link to={a.post_id ? at(`/post/${a.post_id}`) : at(`/u/${a.actor.handle}`)} className="flex min-h-[64px] items-center gap-3 rounded-2xl px-1 py-2 hover:bg-white/[0.05]">
          <Avatar person={a.actor} size={46} />
          <span className="min-w-0 flex-1 text-start"><span className="block text-[14px] leading-snug"><b dir="auto">{a.actor.display_name}</b> {text[a.type]}</span>{a.body && <span dir="auto" className="block truncate text-start text-[13px] text-muted-foreground">{a.body}</span>}<time className="block text-[12px] text-muted-foreground">{formatRelativeTime(a.created_at, L.lang)}</time></span>
          {!a.read_at && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />}
        </Link></li>))}</ul>
    </div>
  );
}
