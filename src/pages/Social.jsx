import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { APP, STANDALONE, at, net } from '@/lib/social/base';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Clapperboard, MessageCircle, Newspaper, Search, Settings, User } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import PageHead from '@/components/PageHead';
import { useAuth } from '@/lib/AuthContext';
import { loadMine, useMine } from '@/lib/social/me';
import { useBadge } from '@/lib/social/live';
import { shortNumber } from '@/lib/social/format';
import Alerts from '@/components/social/Alerts';
import Chat from '@/components/social/Chat';
import Chats from '@/components/social/Chats';
import Join from '@/components/social/Join';
import People from '@/components/social/People';
import Feed, { PostPage } from '@/components/social/Posts';
import Profile from '@/components/social/Profile';
import RingOffer from '@/components/social/RingOffer';
import Reels from '@/components/social/Reels';
import { TagPage, TalkPage } from '@/components/social/Topics';
import Stories from '@/components/social/Stories';
import SettingsView from '@/components/social/SettingsView';
import { Avatar, Busy, Failed, useText } from '@/components/social/ui';
import '@/components/social/social.css';

/** /social in My Zord, and the whole of Zord Chat: the same pages with the same look. */
export default function Social({ settings }) {
  const L = useText();
  const { user } = useAuth();
  const me = useMine();
  const { pathname, search } = useLocation();
  const [failed, setFailed] = useState(false);
  const load = () => loadMine(user.id).then(() => setFailed(false), () => setFailed(true));
  useEffect(() => { if (user?.id) load(); }, [user?.id]);
  const [view = '', raw = ''] = pathname.split('/').slice(STANDALONE ? 1 : 2);
  let arg = raw;
  try { arg = decodeURIComponent(raw); } catch { /* as typed */ }
  const known = me && me.user_id === user?.id;

  if (known && view === 'chat' && arg) return <ChatScreen id={arg} />;
  if (known && view === 'reels') return <Reels first={arg} author={new URLSearchParams(search).get('by')} />;
  const body = known && (view === 'feed' ? <Feed /> : view === 'people' ? <People /> : view === 'alerts' ? <Alerts /> : view === 'settings' ? <SettingsView extra={settings} />
    : view === 'u' ? <Profile key={arg} handle={arg} /> : view === 'post' ? <PostPage key={arg} id={arg} /> : view === 'tag' && arg ? <TagPage key={arg} tag={arg} /> : view === 'talk' && arg ? <TalkPage key={arg} id={arg} /> : <div className="mx-auto max-w-[620px]">{!STANDALONE && <Hub me={me} />}<Stories /><RingOffer /><Chats />{!STANDALONE && <a href={APP.href} className="mx-auto mt-6 grid min-h-11 w-fit place-items-center px-4 text-[13.5px] font-bold text-primary">{L(`افتح التطبيق المستقل ${APP.name}`, `Open the full app, ${APP.name}`)}</a>}</div>);
  return (
    <div dir={L.dir} className="mx-auto min-h-dvh max-w-[1100px] px-4 pb-10 pt-4 font-cairo text-foreground md:px-6" style={STANDALONE ? { paddingTop: 'calc(var(--safe-top) + 16px)' } : undefined}>
      {!known ? <>
        <PageHead title={net(L)} />
        {me === null ? <><Join />{STANDALONE && <button type="button" className="mx-auto mt-4 block min-h-11 px-4 text-[14px] text-muted-foreground" onClick={() => base44.auth.logout().then(() => window.location.reload())}>{L('تسجيل الخروج', 'Sign out')}</button>}</> : failed ? <Failed onRetry={load} /> : <Busy />}
      </> : <>
        <Top view={view} me={me} />
        {body}
      </>}
    </div>
  );
}

/** The My Zord doorway into social: who you are, then one tile per section.
 *  Zord Chat keeps its own home, so only this app shows the hub. */
function Hub({ me }) {
  const L = useText();
  const badge = useBadge();
  const tiles = [
    { to: at('/feed'), Icon: Newspaper, label: L('المنشورات', 'Posts') },
    { to: at('/reels'), Icon: Clapperboard, label: L('ريلز', 'Reels') },
    { to: at('/people'), Icon: Search, label: L('أصدقاء', 'Friends') },
    { to: at('/alerts'), Icon: Bell, label: L('التنبيهات', 'Alerts'), n: badge.alerts },
    { to: at('/settings'), Icon: Settings, label: L('الإعدادات', 'Settings') },
    { to: at(`/u/${me.handle}`), Icon: User, label: L('حسابي', 'Profile') },
  ];
  return (
    <section aria-label={L('روابط التواصل', 'Social shortcuts')} className="mb-4 rounded-3xl border border-ink/[0.09] bg-ink/[0.04] p-3">
      <div className="flex items-center gap-3 px-1 pb-3">
        <Avatar person={me} size={54} />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-black">{me.name || me.handle}</p>
          <p className="truncate text-[12px] font-bold text-muted-foreground" dir="ltr">@{me.handle}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {tiles.map(({ to, Icon, label, n }) => (
          <Link key={to} to={to} className="relative flex flex-col items-center gap-1.5 rounded-2xl bg-ink/[0.05] py-3 text-[11.5px] font-bold text-foreground transition active:scale-[0.97]">
            <Icon size={18} className="text-primary" />
            <span>{label}</span>
            <Dot n={n} />
          </Link>
        ))}
      </div>
    </section>
  );
}

const titleOf = (view, L) => ({ people: L('إضافة أصدقاء', 'Find friends'), alerts: L('التنبيهات', 'Alerts'), settings: STANDALONE ? L('الإعدادات', 'Settings') : L('إعدادات التواصل', 'Social settings'), feed: L('المنشورات', 'Posts'), post: L('منشور', 'Post'), u: L('الحساب', 'Account'), tag: L('وسم', 'Tag'), talk: L('نقاش', 'Talk') }[view] || net(L));
const Dot = ({ n }) => (n > 0 ? <span className="absolute -end-1 -top-1 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-primary px-1 text-[11px] font-black text-primary-foreground">{shortNumber(n)}</span> : null);
function Top({ view, me }) {
  const L = useText();
  const badge = useBadge();
  const tabs = [
    { to: at(), on: view === '', Icon: MessageCircle, text: L('المحادثات', 'Chats'), n: badge.chats },
    { to: at('/feed'), on: ['feed', 'post', 'tag', 'talk'].includes(view), Icon: Newspaper, text: L('المنشورات', 'Posts') },
    { to: at('/reels'), on: false, Icon: Clapperboard, text: L('ريلز', 'Reels') },
  ];
  const act = (on) => `page-icon relative ${on ? '!border-primary !text-primary' : ''}`;
  return (
    <PageHead title={titleOf(view, L)} side={(
      <div className="flex items-center gap-2">
        <Link to={at('/people')} aria-label={L('البحث عن أشخاص', 'Find people')} className={act(view === 'people')}><Search size={19} /></Link>
        <Link to={at('/alerts')} aria-label={badge.alerts ? L(`التنبيهات، ${badge.alerts} جديدة`, `Alerts, ${badge.alerts} new`) : L('التنبيهات', 'Alerts')} className={act(view === 'alerts')}><Bell size={19} /><Dot n={badge.alerts} /></Link>
        {view === 'u' || view === 'settings' ? <Link to={at('/settings')} aria-label={L('إعدادات التواصل', 'Social settings')} className={act(view === 'settings')}><Settings size={19} /></Link>
          : <Link to={at(`/u/${me.handle}`)} aria-label={L('حسابي', 'My account')}><Avatar person={me} size={42} /></Link>}
      </div>)}>
      <nav aria-label={L('أقسام التواصل', 'Social sections')} className="grid grid-cols-3 gap-2 md:max-w-[620px]">
        {tabs.map(({ to, on, Icon, text, n }) => (
          <Link key={to} to={to} aria-current={on ? 'page' : undefined} className={`relative flex min-h-12 items-center justify-center gap-2 rounded-2xl text-[13.5px] font-black ${on ? 'bg-primary text-primary-foreground' : 'bg-ink/[0.06] text-foreground'}`}><Icon size={18} />{text}{!on && <Dot n={n} />}</Link>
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
    <div ref={box} dir={L.dir} className="social-screen fixed inset-x-0 top-0 z-[30] flex h-dvh bg-background font-cairo text-foreground" style={{ paddingTop: 'var(--safe-top)' }}>
      {wide && (
        <aside className="flex w-[340px] shrink-0 flex-col border-e border-ink/[0.09]">
          <div className="flex items-center justify-between px-4 py-3"><h1 className="text-[20px] font-black">{L('المحادثات', 'Chats')}</h1><button type="button" onClick={() => navigate(at())} className="min-h-11 text-[13.5px] font-bold text-primary">{STANDALONE ? L('الرئيسية', 'Home') : L('صفحة التواصل', 'Social page')}</button></div>
          <div ref={list} onScroll={(e) => { listTop = e.currentTarget.scrollTop; }} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4"><Chats active={id} /></div>
        </aside>
      )}
      <div className="min-w-0 flex-1"><Chat key={id} id={id} split={wide} /></div>
    </div>
  );
}
