import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Clapperboard, MessageCircle, Newspaper, Plus, Search, Settings } from 'lucide-react';
import { announce, useBadge } from '@/lib/social/live';
import { shortNumber } from '@/lib/social/format';
import { Composer, forgetPosts } from '@/components/social/Posts';
import { Avatar, iconBtn, useText } from '@/components/social/ui';
import Mark from './Mark';
import brand from './brand.json';

const Dot = ({ n }) => (n > 0 ? <span className="absolute -end-2 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[11px] font-black leading-none text-primary-foreground ring-[3px] ring-background">{shortNumber(n)}</span> : null);

/** The site's own frame: a bar under the thumb on a phone, a rail beside the page on a computer. */
export default function Frame({ view, arg, me, title, children }) {
  const L = useText();
  const badge = useBadge();
  const navigate = useNavigate();
  const [writing, setWriting] = useState(false);
  const mine = view === 'u' && arg === me.handle;
  const places = [
    { to: '/', on: view === '' || view === 'chat', Icon: MessageCircle, text: L('المحادثات', 'Chats'), n: badge.chats },
    { to: '/feed', on: view === 'feed' || view === 'post', Icon: Newspaper, text: L('المنشورات', 'Posts') },
    { to: '/reels', on: view === 'reels', Icon: Clapperboard, text: L('ريلز', 'Reels') },
  ];
  const extra = [
    { to: '/people', on: view === 'people', Icon: Search, text: L('البحث', 'Search') },
    { to: '/alerts', on: view === 'alerts', Icon: Bell, text: L('التنبيهات', 'Alerts'), n: badge.alerts },
  ];
  const rail = ({ to, on, Icon, text, n }) => (
    <Link key={to} to={to} aria-current={on ? 'page' : undefined} className={`flex h-[52px] items-center gap-4 rounded-2xl px-3.5 text-[15.5px] ${on ? 'bg-white/[0.1] font-black' : 'font-bold text-foreground/80 hover:bg-white/[0.05]'}`}>
      <span className="relative"><Icon size={23} strokeWidth={on ? 2.5 : 2} className={on ? 'text-primary' : ''} /><Dot n={n} /></span><span className="hidden xl:block">{text}</span>
    </Link>
  );
  const tab = ({ to, on, Icon, text, n }) => (
    <Link key={to} to={to} aria-current={on ? 'page' : undefined} className={`flex h-[58px] flex-col items-center justify-center gap-1 text-[11.5px] ${on ? 'font-black text-foreground' : 'font-bold text-foreground/60'}`}>
      <span className="relative"><Icon size={23} strokeWidth={on ? 2.6 : 2} className={on ? 'text-primary' : ''} /><Dot n={n} /></span>{text}
    </Link>
  );
  return (
    <div dir={L.dir} className="min-h-dvh bg-background font-cairo text-foreground md:ps-[82px] xl:ps-[244px]">
      <aside className="fixed inset-y-0 start-0 z-[25] hidden w-[82px] flex-col gap-1 border-e border-white/[0.09] px-3 py-5 md:flex xl:w-[244px]">
        <Link to="/" className="mb-5 flex h-11 items-center gap-3 px-2.5"><Mark size={36} /><b dir="ltr" className="hidden text-[20px] font-black xl:block">{brand.name}</b></Link>
        {places.map(rail)}{extra.map(rail)}
        <button type="button" onClick={() => setWriting(true)} className="mt-3 flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-primary text-[15px] font-black text-primary-foreground active:scale-[.98]"><Plus size={22} strokeWidth={2.6} /><span className="hidden xl:block">{L('نشر', 'Post')}</span></button>
        <Link to={`/u/${me.handle}`} aria-current={mine ? 'page' : undefined} className="mt-auto flex h-[60px] items-center gap-3 rounded-2xl px-1.5 hover:bg-white/[0.05]"><Avatar person={me} size={44} /><span className="hidden min-w-0 xl:block"><b dir="auto" className="block truncate text-start text-[14.5px]">{me.display_name}</b><span dir="ltr" className="block truncate text-[12.5px] text-muted-foreground">@{me.handle}</span></span></Link>
      </aside>

      <header className="sticky top-0 z-[20] flex items-center gap-1 bg-background/95 px-2 pb-1 ps-4 md:hidden" style={{ paddingTop: 'calc(var(--safe-top) + 6px)' }}>
        {view === '' ? <h1 className="flex flex-1 items-center gap-2.5 text-[21px] font-black"><Mark size={32} /><span dir="ltr">{brand.name}</span></h1> : <h1 className="flex-1 truncate text-[21px] font-black">{title}</h1>}
        {extra.map(({ to, on, Icon, text, n }) => <Link key={to} to={to} aria-label={n ? `${text} ${n}` : text} className={`${iconBtn} ${on ? '!text-primary' : ''}`}><span className="relative"><Icon size={22} /><Dot n={n} /></span></Link>)}
        {mine && <Link to="/settings" aria-label={L('الإعدادات', 'Settings')} className={iconBtn}><Settings size={21} /></Link>}
      </header>
      <main className="mx-auto max-w-[960px] px-4 pb-[calc(var(--safe-bottom)+92px)] pt-2 md:px-8 md:pb-16 md:pt-8">
        <div className="mx-auto mb-5 hidden max-w-[620px] items-center md:flex"><h1 className="flex-1 text-[30px] font-black">{view === '' ? L('المحادثات', 'Chats') : title}</h1>{mine && <Link to="/settings" aria-label={L('الإعدادات', 'Settings')} className={iconBtn}><Settings size={21} /></Link>}</div>
        {children}
      </main>
      <nav aria-label={L('التنقل', 'Navigation')} className="fixed inset-x-0 bottom-0 z-[25] grid grid-cols-5 border-t border-white/[0.1] bg-background md:hidden" style={{ paddingBottom: 'var(--safe-bottom)' }}>
        {tab(places[0])}{tab(places[1])}
        <button type="button" onClick={() => setWriting(true)} aria-label={L('نشر جديد', 'New post')} className="grid h-[58px] place-items-center"><span className="grid h-11 w-[52px] place-items-center rounded-2xl bg-primary text-primary-foreground"><Plus size={25} strokeWidth={2.6} /></span></button>
        {tab(places[2])}
        <Link to={`/u/${me.handle}`} aria-current={mine ? 'page' : undefined} className={`flex h-[58px] flex-col items-center justify-center gap-1 text-[11.5px] ${mine ? 'font-black' : 'font-bold text-foreground/60'}`}><span className={`rounded-full ${mine ? 'ring-2 ring-primary' : ''}`}><Avatar person={me} size={24} /></span>{L('حسابي', 'Me')}</Link>
      </nav>
      <Composer open={writing} start={view === '' ? 'story' : view === 'reels' ? 'reel' : 'post'} onClose={() => setWriting(false)} onPosted={(row) => { forgetPosts(); announce('posted', row); navigate(row.kind === 'story' ? '/' : '/feed'); }} />
    </div>
  );
}
