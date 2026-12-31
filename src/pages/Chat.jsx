import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle, Settings, Users } from 'lucide-react';
import PageHead from '@/components/PageHead';
import ChatView from '@/components/chat/Chat';
import Chats from '@/components/chat/Chats';
import Join from '@/components/chat/Join';
import People from '@/components/chat/People';
import Profile from '@/components/chat/Profile';
import RingOffer from '@/components/chat/RingOffer';
import SettingsView from '@/components/chat/SettingsView';
import { Avatar, Busy, Empty, Failed, solid, useText } from '@/components/chat/ui';
import { useAuth } from '@/lib/AuthContext';
import { at, isChatId } from '@/lib/chat/base';
import { shortNumber } from '@/lib/chat/format';
import { useBadge } from '@/lib/chat/live';
import { loadMine, useMine } from '@/lib/chat/me';
import '@/components/chat/chat.css';

/** /chat: my conversations, friends, one conversation, settings. */
export default function Chat() {
  const L = useText();
  const { user } = useAuth();
  const me = useMine();
  const { pathname } = useLocation();
  const [failed, setFailed] = useState(false);
  const load = () => loadMine(user.id).then(() => setFailed(false), () => setFailed(true));
  useEffect(() => { if (user?.id) load(); }, [user?.id]);
  const [view = '', raw = ''] = pathname.split('/').slice(2);
  let arg = raw;
  try { arg = decodeURIComponent(raw); } catch { /* as typed */ }
  const known = me && me.user_id === user?.id;
  const title = { people: L('الأصدقاء', 'Friends'), settings: L('إعدادات المحادثات', 'Chat settings'), u: L('الحساب', 'Account') }[view] || L('المحادثات', 'Chats');

  if (known && isChatId(view)) return <ChatScreen id={view} />;
  return (
    <div dir={L.dir} className="mx-auto min-h-[70dvh] max-w-[1100px] px-4 pb-10 pt-4 font-cairo text-foreground md:px-6">
      {!known ? <>
        <PageHead title={L('المحادثات', 'Chats')} />
        {!user?.id ? <Empty title={L('سجل الدخول لتفتح المحادثات', 'Sign in to open chats')}><Link to="/login?from_url=%2Fchat" className={solid}>{L('تسجيل الدخول', 'Sign in')}</Link></Empty>
          : me === null ? <Join /> : failed ? <Failed onRetry={load} /> : <Busy />}
      </> : <>
        <Top view={view} title={title} me={me} />
        {view === 'people' ? <People /> : view === 'settings' ? <SettingsView /> : view === 'u' && arg ? <Profile key={arg} handle={arg} />
          : <div className="mx-auto max-w-[620px]"><RingOffer /><Chats /></div>}
      </>}
    </div>
  );
}

const Dot = ({ n }) => (n > 0 ? <span className="absolute -end-1 -top-1 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground">{shortNumber(n)}</span> : null);
function Top({ view, title, me }) {
  const L = useText();
  const badge = useBadge();
  const tabs = [
    { to: at(), on: view === '', Icon: MessageCircle, text: L('المحادثات', 'Chats'), n: badge.chats },
    { to: at('/people'), on: view === 'people', Icon: Users, text: L('الأصدقاء', 'Friends'), n: badge.asks },
  ];
  return (
    <PageHead title={title} side={(
      <div className="flex items-center gap-2">
        <Link to={at('/settings')} aria-label={L('إعدادات المحادثات', 'Chat settings')} className={`page-icon ${view === 'settings' ? '!border-primary !text-primary' : ''}`}><Settings size={19} /></Link>
        <Link to={at(`/u/${me.handle}`)} aria-label={L('حسابي', 'My account')}><Avatar person={me} size={42} /></Link>
      </div>)}>
      <nav aria-label={L('أقسام المحادثات', 'Chat sections')} className="mx-auto grid w-full max-w-[620px] grid-cols-2 gap-2">
        {tabs.map(({ to, on, Icon, text, n }) => (
          <Link key={to} to={to} aria-current={on ? 'page' : undefined} className={`relative flex min-h-12 items-center justify-center gap-2 rounded-2xl text-[14px] font-black ${on ? 'bg-primary text-primary-foreground' : 'bg-ink/[0.06] text-foreground'}`}><Icon size={18} />{text}{!on && <Dot n={n} />}</Link>
        ))}
      </nav>
    </PageHead>
  );
}

let listTop = 0; // the list keeps its place while chats change beside it
/** A chat fills the phone; on a wide screen the list stays beside it. */
function ChatScreen({ id }) {
  const L = useText();
  const navigate = useNavigate();
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 900px)').matches);
  const box = useRef(null);
  const list = useRef(null);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 900px)');
    const f = () => setWide(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  // The keyboard covers the page without resizing it on iOS; follow what is visible.
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const fit = () => { if (vv.scale > 1.01 || !box.current) return; box.current.style.height = `${vv.height}px`; box.current.style.top = `${vv.offsetTop}px`; };
    fit();
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);
  useLayoutEffect(() => { if (list.current) list.current.scrollTop = listTop; }, [wide]);
  return (
    <div ref={box} dir={L.dir} className="chat-screen fixed inset-x-0 top-0 z-[30] flex h-dvh bg-background font-cairo text-foreground" style={{ paddingTop: 'var(--safe-top)' }}>
      {wide && (
        <aside className="flex w-[340px] shrink-0 flex-col border-e border-ink/[0.09]">
          <div className="flex items-center justify-between px-4 py-3"><h1 className="text-[20px] font-black">{L('المحادثات', 'Chats')}</h1><button type="button" onClick={() => navigate(at())} className="min-h-11 text-[13.5px] font-bold text-primary">{L('رجوع', 'Back')}</button></div>
          <div ref={list} onScroll={(e) => { listTop = e.currentTarget.scrollTop; }} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4"><Chats active={id} /></div>
        </aside>
      )}
      <div className="min-w-0 flex-1"><ChatView key={id} id={id} split={wide} /></div>
    </div>
  );
}
