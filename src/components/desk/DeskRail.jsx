import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpen, CalendarDays, ChevronsLeft, ChevronsRight, Film, Flame, Heart, History, Home as HomeIcon,
  Layers, Menu, MessageCircle, Newspaper, Settings as SettingsIcon, Shield, Users, Zap,
} from 'lucide-react';
import BrandLogo from '@/components/BrandLogo';
import Cover from '@/components/media/Cover';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useAuth } from '@/lib/AuthContext';
import { useBadge } from '@/lib/chat/live';
import { CONTINUE_EVENT, getContinue } from '@/lib/continueStore';
import { setRail, useRail } from '@/lib/deskRail';
import { useLang } from '@/lib/i18n';
import { detailPathFor } from '@/lib/workId';

const GROUPS = [
  { items: [
    { path: '/', key: 'nav.home', Icon: HomeIcon },
    { path: '/latest', key: 'nav.latest', Icon: Zap },
    { path: '/schedule', key: 'nav.schedule', Icon: CalendarDays },
    { path: '/seasons', key: 'nav.seasons', Icon: Layers },
  ] },
  { title: 'rail.browse', items: [
    { path: '/movies', key: 'drawer.nav.movies', Icon: Film },
    { path: '/characters', key: 'drawer.nav.characters', Icon: Users },
    { path: '/news', key: 'nav.news', Icon: Newspaper },
    { path: '/chrono', label: 'Chrono Drop', Icon: Flame },
  ] },
  { title: 'rail.mine', items: [
    { path: '/library', key: 'nav.library', Icon: BookOpen },
    { path: '/favorites', key: 'drawer.nav.favorites', Icon: Heart },
    { path: '/history', key: 'drawer.nav.history', Icon: History },
    { path: '/chat', key: 'drawer.nav.chat', Icon: MessageCircle },
  ] },
];

const isActive = (pathname, path) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`));

function Item({ path, text, Icon, pathname, badge = 0 }) {
  const active = isActive(pathname, path);
  return (
    <li>
      <Link to={path} data-route={path} title={text} aria-current={active ? 'page' : undefined} className="rail-item"
        onClick={() => { if (pathname === path) window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
        <span className="rail-icon"><Icon size={19} strokeWidth={active ? 2.3 : 1.9} /></span>
        <span className="rail-label">{text}</span>
        {badge > 0 && <span className="rail-badge">{badge > 99 ? '99+' : badge}</span>}
      </Link>
    </li>
  );
}

/** The works this person was in the middle of, one press away from any page. */
function Resume() {
  const { t } = useLang();
  const [items, setItems] = useState(() => getContinue());
  useEffect(() => {
    const read = () => setItems(getContinue());
    window.addEventListener(CONTINUE_EVENT, read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener(CONTINUE_EVENT, read); window.removeEventListener('storage', read); };
  }, []);
  if (!items.length) return null;
  return (
    <div className="rail-resume">
      <p className="rail-title">{t('rail.resume')}</p>
      <ul>
        {items.slice(0, 3).map((it) => (
          <li key={`${it.type}:${it.malId}`}>
            <Link to={detailPathFor(it.type, it.malId)} title={it.title} className="rail-work">
              <span className="rail-cover"><Cover src={it.imageUrl} section={it.type} workId={it.malId} title={it.title} loading="lazy" /></span>
              <span className="min-w-0">
                <span dir="auto" className="zord-title block truncate text-[13px] font-bold text-foreground">{it.title}</span>
                <span className="block truncate text-[12px] text-muted-foreground">{t(it.unit === 'episode' ? 'home.nextEpisode' : 'continue.chapterNumber', { n: it.number })}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The menu of computers: always beside the page, on the side Arabic starts from. */
export default function DeskRail() {
  const { t, dir } = useLang();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { sections } = useAdminAccess();
  const { chats, asks } = useBadge();
  const rail = useRail();
  const name = user?.full_name || user?.email || t('drawer.account.guest');
  const full = rail === 'full' || (rail === 'auto' && window.innerWidth >= 1280);
  const size = t(full ? 'rail.shrink' : 'rail.grow');

  return (
    <aside className="desk-rail" dir={dir}>
      <div className="rail-top">
        <Link to="/" className="rail-brand" title="My Zord" onContextMenu={(e) => e.preventDefault()}>
          <BrandLogo size={36} textClassName="rail-word" />
        </Link>
        <button type="button" onClick={() => setRail(full ? 'mini' : 'full')} title={size} aria-label={size} className="rail-size">
          {full ? <ChevronsRight size={17} /> : <ChevronsLeft size={17} />}
        </button>
      </div>

      <nav className="rail-scroll" aria-label={t('nav.primary')}>
        {GROUPS.map(({ title, items }) => (
          <div key={title || 'main'} className="rail-group">
            {title && <p className="rail-title">{t(title)}</p>}
            <ul>
              {items.map(({ path, key, label, Icon }) => (
                <Item key={path} path={path} text={key ? t(key) : label} Icon={Icon} pathname={pathname} badge={path === '/chat' ? chats + asks : 0} />
              ))}
            </ul>
          </div>
        ))}
        <Resume />
      </nav>

      <div className="rail-foot">
        <ul>
          <Item path="/settings" text={t('drawer.nav.settings')} Icon={SettingsIcon} pathname={pathname} />
          {sections.length > 0 && <Item path="/admin" text={t('drawer.admin')} Icon={Shield} pathname={pathname} />}
        </ul>
        <div className="rail-me">
          <Link to="/profile" title={name} className="rail-profile">
            <span className="rail-avatar">
              {user?.profile_image ? <img src={user.profile_image} alt="" /> : name.trim().charAt(0).toUpperCase()}
            </span>
            <span dir="auto" className="rail-label zord-title truncate">{name}</span>
          </Link>
          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('zord-open-menu'))} title={t('nav.moreTitle')} aria-label={t('nav.moreTitle')} className="rail-size">
            <Menu size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
}
