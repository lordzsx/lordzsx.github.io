import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell, Film, Flame, Heart, History, Info, Languages, LogOut, MessagesSquare, Newspaper,
  Settings as SettingsIcon, Shield, Smartphone, Sparkles, Users, Wrench, X,
} from 'lucide-react';
import CommunityLinks from '@/components/community/CommunityLinks';
import AccountSheet from '@/components/accounts/AccountSheet';
import { base44 } from '@/api/base44Client';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { isSiteManager } from '@/lib/adminAccess';
import { useAuth } from '@/lib/AuthContext';
import { useLang } from '@/lib/i18n';
import { countWaiting } from '@/lib/siteAgents';
import { useBadge } from '@/lib/social/live';

// Latest, Library, Home, Schedule and Seasons live in the bottom bar and the
// desktop header, so they are not repeated here. Everyone gets the same menu in
// the same places: what only some accounts have goes after the shared part.
const PLACES = [
  { path: '/movies', icon: Film, labelKey: 'drawer.nav.movies' },
  { path: '/characters', icon: Users, labelKey: 'drawer.nav.characters' },
  { path: '/favorites', icon: Heart, labelKey: 'drawer.nav.favorites' },
  { path: '/history', icon: History, labelKey: 'drawer.nav.history' },
  { path: '/news', icon: Newspaper, labelKey: 'nav.news' },
  { path: '/notifications', icon: Bell, labelKey: 'drawer.nav.notifications' },
];
const ROWS = [
  { path: '/settings', icon: SettingsIcon, labelKey: 'drawer.nav.settings' },
  { path: '/translate', icon: Languages, labelKey: 'team.title' },
  { path: '/chrono', icon: Flame, label: 'Chrono Drop' },
  { event: 'zord-open-install', icon: Smartphone, labelKey: 'drawer.nav.install' },
  { event: 'zord-open-update', icon: Sparkles, labelKey: 'drawer.nav.update' },
  { event: 'zord-open-repair', icon: Wrench, labelKey: 'drawer.nav.repair' },
  { path: '/about', icon: Info, labelKey: 'drawer.nav.about' },
];

const isActivePath = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`);

export default function SystemDrawer({ open, onClose }) {
  const { t, lang, setLang, dir } = useLang();
  const { user } = useAuth();
  const { pathname } = useLocation();
  // Checked again each time the menu opens, so the admin entry is never stale.
  const { me, sections } = useAdminAccess(open);
  const manager = isSiteManager(me);
  const social = useBadge();
  const unread = social.chats + social.alerts;
  const onSocial = isActivePath(pathname, '/social');
  const [waiting, setWaiting] = useState(0);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const touch = useRef(null);

  useEffect(() => {
    if (!open || !manager) { setWaiting(0); return undefined; }
    let live = true;
    countWaiting().then((n) => live && setWaiting(n), () => {});
    return () => { live = false; };
  }, [open, manager]);

  const email = user?.email || '';
  const name = user?.full_name || email || t('drawer.account.guest');

  // The menu sits on the right in both languages: swiping right puts it away.
  const onTouchStart = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (dx > 80 && dx > Math.abs(dy) * 1.5) onClose();
  };
  const fire = (event) => {
    onClose();
    setTimeout(() => window.dispatchEvent(new CustomEvent(event)), 60);
  };

  const row = 'flex min-h-12 w-full items-center gap-3.5 rounded-xl px-3 text-start text-[13.5px] font-bold';
  return (
    <>
      <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="menu-shade fixed inset-0 z-[76] bg-black/75" />
          <Dialog.Content
            id="zord-system-drawer"
            data-zord-overlay
            dir={dir}
            aria-describedby={undefined}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            className="menu-panel fixed inset-y-0 right-0 z-[77] flex w-[min(88vw,360px)] flex-col bg-[#0c0b0d] text-white outline-none"
            style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}
          >
            <div className="flex h-14 shrink-0 items-center ps-5">
              <Dialog.Title className="flex-1 text-[17px] font-black">{t('drawer.menu')}</Dialog.Title>
              <Dialog.Close aria-label={t('nav.close')} className="grid h-14 w-14 place-items-center text-white/75"><X size={20} /></Dialog.Close>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
              <div className="flex items-center gap-2">
                <Link to="/profile" onClick={onClose} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl">
                  <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 text-[17px] font-black">
                    {user?.profile_image ? <img src={user.profile_image} alt="" className="h-full w-full object-cover" /> : name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span dir="auto" className="zord-title block truncate text-[14.5px] font-black">{name}</span>
                    <span dir="ltr" className="zord-title block min-h-[18px] truncate text-[12px] text-white/60">{email !== name && email}</span>
                  </span>
                </Link>
                <button type="button" onClick={() => { onClose(); setAccountsOpen(true); }} className="h-11 shrink-0 rounded-xl border border-white/[0.14] px-3 text-[12px] font-bold text-white/85">
                  {t('drawer.switchAccount')}
                </button>
              </div>

              <nav aria-label={t('drawer.menu')} className="mt-4">
                <Link to="/social" onClick={onClose} aria-current={onSocial ? 'page' : undefined}
                  className={`mb-2 flex min-h-[64px] items-center gap-3.5 rounded-2xl px-4 ${onSocial ? 'bg-white text-black' : 'bg-white/[0.06] text-white/90 active:bg-white/[0.12]'}`}>
                  <MessagesSquare size={23} strokeWidth={1.9} className="shrink-0" />
                  <span className="min-w-0 flex-1"><span className="block text-[14px] font-black">{t('drawer.nav.social')}</span><span className={`block truncate text-[12px] ${onSocial ? 'text-black/65' : 'text-white/60'}`}>{t('drawer.nav.social.note')}</span></span>
                  {unread > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-[12px] font-black text-primary-foreground">{unread > 99 ? '99+' : unread}</span>}
                </Link>
                <ul className="grid grid-cols-3 gap-2">
                  {PLACES.map(({ path, icon: Icon, labelKey }) => {
                    const active = isActivePath(pathname, path);
                    return (
                      <li key={path}>
                        <Link to={path} onClick={onClose} aria-current={active ? 'page' : undefined}
                          className={`flex h-[84px] flex-col items-center justify-center gap-2 rounded-2xl px-1 text-center text-[12.5px] font-bold leading-tight ${active ? 'bg-white text-black' : 'bg-white/[0.06] text-white/90 active:bg-white/[0.12]'}`}>
                          <Icon size={21} strokeWidth={1.9} />{t(labelKey)}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <ul className="mt-4">
                  {ROWS.map(({ path, event, icon: Icon, labelKey, label }) => {
                    const active = !!path && isActivePath(pathname, path);
                    const inside = <><Icon size={19} strokeWidth={1.9} className="shrink-0" /><span className="flex-1">{labelKey ? t(labelKey) : label}</span></>;
                    return (
                      <li key={path || event}>
                        {path
                          ? <Link to={path} onClick={onClose} aria-current={active ? 'page' : undefined} className={`${row} ${active ? 'bg-white text-black' : 'text-white/85 active:bg-white/[0.08]'}`}>{inside}</Link>
                          : <button type="button" onClick={() => fire(event)} className={`${row} text-white/85 active:bg-white/[0.08]`}>{inside}</button>}
                      </li>
                    );
                  })}
                  {sections.length > 0 && (
                    <li>
                      <Link to="/admin" onClick={onClose} aria-current={isActivePath(pathname, '/admin') ? 'page' : undefined} className={`${row} ${isActivePath(pathname, '/admin') ? 'bg-white text-black' : 'text-white/85 active:bg-white/[0.08]'}`}>
                        <Shield size={19} strokeWidth={1.9} className="shrink-0" /><span className="flex-1">{t('drawer.admin')}</span>
                        {waiting > 0 && <span aria-label={t('drawer.admin.waiting', { n: waiting })} className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-[11px] font-black text-black">{waiting}</span>}
                      </Link>
                    </li>
                  )}
                </ul>
              </nav>
              <div className="mt-4 min-h-10"><CommunityLinks compact /></div>
            </div>

            <div className="flex shrink-0 items-center gap-2 border-t border-white/[0.1] px-4 py-3">
              <div role="group" aria-label={t('drawer.language')} className="flex flex-1 rounded-xl bg-white/[0.07] p-1">
                {[['ar', 'العربية'], ['en', 'English']].map(([id, label]) => (
                  <button key={id} type="button" lang={id} aria-pressed={lang === id} onClick={() => setLang(id)}
                    className={`h-10 flex-1 rounded-lg text-[12.5px] font-black ${lang === id ? 'bg-white text-black' : 'text-white/70'}`}>{label}</button>
                ))}
              </div>
              <button type="button" onClick={() => { onClose(); base44.auth.logout('/login'); }} className="flex h-12 shrink-0 items-center gap-2 rounded-xl px-3 text-[12.5px] font-bold text-[#ff8c9b]">
                <LogOut size={17} />{t('drawer.logout')}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <AccountSheet open={accountsOpen} onClose={() => setAccountsOpen(false)} currentEmail={email} />
    </>
  );
}
