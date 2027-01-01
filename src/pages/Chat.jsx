import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, MessageCircle, Settings, Users } from 'lucide-react';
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
import { useLook } from '@/lib/chat/extras';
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
  // Signing in to chat failed on a dropped line: try again by itself once it is back.
  useEffect(() => { if (!failed) return undefined; window.addEventListener('online', load); return () => window.removeEventListener('online', load); }, [failed]);
  useEffect(() => { if (user?.id) load(); }, [user?.id]);
  const [view = '', raw = ''] = pathname.split('/').slice(2);
  let arg = raw;
  try { arg = decodeURIComponent(raw); } catch { /* as typed */ }
  const known = me && me.user_id === user?.id;
  const title = { people: L('الأصدقاء', 'Friends'), settings: L('إعدادات المحادثات', 'Chat settings'), u: L('الحساب', 'Account') }[view] || L('المحادثات', 'Chats');

  const wide = useWide();
  if (known && (isChatId(view) || (wide && !view && me))) return <ChatScreen id={isChatId(view) ? view : ''} wide={wide} me={me} />;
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

const Dot = ({ n }) => (n > 0 ? <span className="grid h-[19px] min-w-[19px] place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground">{shortNumber(n)}</span> : null);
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
      <nav aria-label={L('أقسام المحادثات', 'Chat sections')} className="mx-auto grid w-full max-w-[620px] grid-cols-2 rounded-full bg-ink/[0.06] p-1">
        {tabs.map(({ to, on, Icon, text, n }) => (
          <Link key={to} to={to} aria-current={on ? 'page' : undefined} className={`relative flex min-h-11 items-center justify-center gap-2 rounded-full text-[14px] font-black ${on ? 'bg-primary text-primary-foreground' : 'text-foreground'}`}><Icon size={18} />{text}{!on && <Dot n={n} />}</Link>
        ))}
      </nav>
    </PageHead>
  );
}

const WIDE = '(min-width: 900px)';
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia(WIDE);
    const f = () => setWide(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return wide;
}

let listTop = 0; // the list keeps its place while chats change beside it
/** A chat fills the phone; on a wide screen the list stays beside it, also when none is open yet. */
function ChatScreen({ id, wide, me }) {
  const L = useText();
  const navigate = useNavigate();
  const badge = useBadge();
  const box = useRef(null);
  const list = useRef(null);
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
  const icon = 'relative grid h-11 w-11 place-items-center rounded-full text-ink/80 hover:bg-ink/[0.08]';
  return (
    <div ref={box} dir={L.dir} className={`chat-screen fixed left-0 right-[var(--rail-w)] top-0 flex h-dvh bg-background font-cairo text-foreground ${wide ? 'z-[60]' : 'z-[30]'}`} style={{ paddingTop: 'var(--safe-top)' }}>
      {wide && (
        <aside className="flex w-[370px] shrink-0 flex-col border-e border-ink/[0.09]">
          <div className="flex min-h-[60px] items-center gap-0.5 px-2">
            <button type="button" onClick={() => navigate('/')} aria-label={L('العودة إلى الموقع', 'Back to the site')} title={L('العودة إلى الموقع', 'Back to the site')} className={`${icon} lg:hidden`}><ArrowRight size={21} className="ltr:rotate-180" /></button>
            <h1 className="flex-1 px-1 text-[20px] font-black lg:px-3">{L('المحادثات', 'Chats')}</h1>
            <Link to={at('/people')} aria-label={L('الأصدقاء', 'Friends')} title={L('الأصدقاء', 'Friends')} className={icon}><Users size={20} />{badge.asks > 0 && <span className="absolute end-0 top-0"><Dot n={badge.asks} /></span>}</Link>
            <Link to={at('/settings')} aria-label={L('إعدادات المحادثات', 'Chat settings')} title={L('إعدادات المحادثات', 'Chat settings')} className={icon}><Settings size={20} /></Link>
            <Link to={at(`/u/${me.handle}`)} aria-label={L('حسابي', 'My account')} className="ms-1"><Avatar person={me} size={36} /></Link>
          </div>
          <div ref={list} onScroll={(e) => { listTop = e.currentTarget.scrollTop; }} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 pt-1"><RingOffer /><Chats active={id} /></div>
        </aside>
      )}
      <div className="min-w-0 flex-1">{id ? <ChatView key={id} id={id} split={wide} /> : <Welcome />}</div>
    </div>
  );
}
function Welcome() {
  const L = useText();
  const look = useLook();
  return (
    <div className="chat-room grid h-full place-items-center" data-wall={look.wall}>
      <div className="flex max-w-[36ch] flex-col items-center text-center">
        <span className="grid h-24 w-24 place-items-center rounded-full bg-primary/20 text-primary"><MessageCircle size={42} strokeWidth={1.7} /></span>
        <h2 className="mt-5 text-[22px] font-black">{L('اختر محادثة', 'Pick a chat')}</h2>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">{L('أو ابدأ واحدة جديدة من القلم أعلى القائمة.', 'Or start a new one with the pen above the list.')}</p>
        <p className="mt-6 inline-flex items-center gap-2 text-[12.5px] text-muted-foreground"><Lock size={14} />{L('لا يرى محادثاتك أي عضو آخر', 'No other member can see your chats')}</p>
      </div>
    </div>
  );
}
