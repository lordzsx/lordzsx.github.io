import { useState, useEffect } from 'react';
import CommunityLinks from '@/components/community/CommunityLinks';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  X, ChevronLeft, Flame, Shield, Users, Info, LogOut, Film,
  Settings as SettingsIcon, Languages, Heart, Bell, Newspaper, Sparkles, History, Wrench, Search,
} from 'lucide-react';
import { canAccessAdmin } from '@/lib/auditLog';
import { base44 } from '@/api/base44Client';
import { readAccounts } from '@/lib/accountsStore';
import AccountSheet from '@/components/accounts/AccountSheet';
import { useLang } from '@/lib/i18n';
import { useAuth } from '@/lib/AuthContext';
import BrandLogo from '@/components/BrandLogo';

// Primary destinations already live in the bottom bar / desktop side rail.
// The drawer only adds the pages those bars do not show, so a page never
// appears twice in the navigation.
const GROUPS = [
  {
    titleKey: 'drawer.group.browse',
    items: [
      { path: '/search', icon: Search, labelKey: 'drawer.nav.search', subKey: 'drawer.nav.search.sub' },
      { path: '/characters', icon: Users, labelKey: 'drawer.nav.characters', subKey: 'drawer.nav.characters.sub' },
      { path: '/movies', icon: Film, labelKey: 'drawer.nav.movies', subKey: 'drawer.nav.movies.sub' },
    ],
  },
  {
    titleKey: 'drawer.group.library',
    items: [
      { path: '/history', icon: History, labelKey: 'drawer.nav.history', subKey: 'drawer.nav.history.sub' },
      { path: '/favorites', icon: Heart, labelKey: 'drawer.nav.favorites', subKey: 'drawer.nav.favorites.sub' },
    ],
  },
  {
    titleKey: 'drawer.group.account',
    items: [
      { path: '/notifications', icon: Bell, labelKey: 'drawer.nav.notifications', subKey: 'drawer.nav.notifications.sub' },
      { path: '/settings', icon: SettingsIcon, labelKey: 'drawer.nav.settings', subKey: 'drawer.nav.settings.sub' },
      { action: 'repair', icon: Wrench, labelKey: 'drawer.nav.repair', subKey: 'drawer.nav.repair.sub' },
    ],
  },
  {
    titleKey: 'drawer.group.more',
    items: [
      { path: '/news', icon: Newspaper, labelKey: 'nav.news', subKey: 'drawer.nav.news.sub' },
      { action: 'update', icon: Sparkles, labelKey: 'drawer.nav.update', subKey: 'drawer.nav.update.sub' },
      { path: '/chrono', icon: Flame, label: 'Chrono Drop', subKey: 'drawer.nav.chrono.sub' },
      { path: '/about', icon: Info, labelKey: 'drawer.nav.about', subKey: 'drawer.nav.about.sub' },
    ],
  },
];

const isActivePath = (pathname, path) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`));

export default function SystemDrawer({ open, onClose }) {
  const { t, lang, setLang, dir } = useLang();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isAdmin, setIsAdmin] = useState(false);
  const [pending, setPending] = useState(0);
  const [email, setEmail] = useState(null);
  const [accountsOpen, setAccountsOpen] = useState(false);

  useEffect(() => {
    (async () => {
      const a = await canAccessAdmin();
      setIsAdmin(a);
      try { const me = await base44.auth.me(); setEmail(me?.email || null); } catch { /* offline */ }
      if (a) {
        const r = await base44.entities.PermissionRequest.filter({ status: 'pending' }, '-created_date', 100).catch(() => []);
        setPending(r.length);
      }
    })();
  }, []);

  const signedInEmail = user?.email || email || '';
  const displayName = user?.full_name || signedInEmail || t('drawer.account.guest');
  const initial = String(displayName || '?').trim().charAt(0).toUpperCase();

  const go = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm"
          />

          <motion.aside
            id="zord-system-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t('drawer.menu')}
            dir={dir}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.16}
            onDragEnd={(_, info) => {
              if (info.offset.x > 80) onClose();
            }}
            className="fixed top-0 right-0 bottom-0 z-[70] flex w-[min(90vw,23rem)] flex-col"
            style={{
              background: 'linear-gradient(180deg, #131316 0%, #08080a 58%, #050506 100%)',
              borderLeft: '1px solid rgb(var(--neon-rgb) / 0.22)',
              boxShadow: '-24px 0 70px -28px rgba(0,0,0,1), -1px 0 0 rgb(var(--neon-rgb) / 0.10)',
              paddingTop: 'calc(var(--safe-top) + 14px)',
              paddingBottom: 'calc(var(--safe-bottom) + 12px)',
            }}
          >
            <div className="flex items-center justify-between px-5 pb-4">
              <div className="flex min-w-0 items-center gap-3">
                <BrandLogo size={36} />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-black text-white">{t('drawer.menu')}</p>
                  <p className="mt-0.5 truncate text-[9.5px] text-white/35">{t('drawer.menuHint')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('nav.close')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-white/55 active:scale-95"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mx-4 mb-3 rounded-[22px] border border-white/[0.08] p-3"
              style={{ background: 'linear-gradient(135deg, rgb(var(--neon-rgb) / 0.14), rgba(255,255,255,0.03))' }}
            >
              <button type="button" onClick={() => go('/profile')} className="flex w-full items-center gap-3 text-start">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-primary/20 text-[15px] font-black text-white">
                  {user?.profile_image
                    ? <img src={user.profile_image} alt="" className="h-full w-full object-cover" />
                    : initial}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-black text-white">{displayName}</span>
                  <span className="mt-0.5 block truncate text-[9.5px] text-white/40">
                    {signedInEmail || t('drawer.account.guest')}
                  </span>
                </span>
                <ChevronLeft size={14} className="shrink-0 text-white/35" />
              </button>
              <button
                type="button"
                onClick={() => { onClose(); setAccountsOpen(true); }}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2 py-2 text-[10px] font-black text-white/75 active:scale-[0.98]"
              >
                <Users size={12} /> {t('drawer.switchAccount')}
                <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] text-primary">{readAccounts().length}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-3" style={{ overscrollBehavior: 'contain' }}>
              {GROUPS.map((group) => (
                <section key={group.titleKey} className="mb-3">
                  <p className="px-2 pb-1.5 pt-2 text-[9px] font-black uppercase tracking-[0.18em] text-white/25">
                    {t(group.titleKey)}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const active = isActivePath(location.pathname, item.path);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.path || item.action}
                          to={item.path || location.pathname}
                          onClick={(event) => {
                            onClose();
                            if (item.action === 'update') {
                              event.preventDefault();
                              setTimeout(() => window.dispatchEvent(new Event('zord-open-update')), 60);
                            }
                            if (item.action === 'repair') {
                              event.preventDefault();
                              setTimeout(() => window.dispatchEvent(new CustomEvent('zord-open-repair')), 60);
                            }
                          }}
                          aria-current={active ? 'page' : undefined}
                          className={`group flex min-w-0 items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors ${active ? 'border-primary/35' : 'border-transparent hover:border-white/[0.06] hover:bg-white/[0.035]'}`}
                          style={active ? { background: 'linear-gradient(135deg, rgb(var(--neon-rgb) / 0.15), rgb(var(--neon-rgb) / 0.04))' } : undefined}
                        >
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                            style={{
                              background: active ? 'rgb(var(--neon-rgb) / 0.18)' : 'rgba(255,255,255,0.035)',
                              borderColor: active ? 'rgb(var(--neon-rgb) / 0.35)' : 'rgba(255,255,255,0.06)',
                              color: active ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.55)',
                            }}
                          >
                            <Icon size={16} strokeWidth={active ? 2.2 : 1.8} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={`block truncate text-[12px] ${active ? 'font-black text-white' : 'font-bold text-white/80'}`}>
                              {item.labelKey ? t(item.labelKey) : item.label}
                            </span>
                            <span className="mt-0.5 block truncate text-[9.5px] text-white/35">{item.subKey ? t(item.subKey) : item.sub}</span>
                          </span>
                          {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" style={{ boxShadow: '0 0 8px rgb(var(--neon-rgb) / 0.9)' }} />}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => go('/admin')}
                  className="mt-2 flex w-full items-center gap-3 rounded-2xl border border-primary/30 bg-primary/[0.07] px-3 py-2.5 text-start active:scale-[0.99]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Shield size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-black text-primary">{t('drawer.admin')}</span>
                    <span className="mt-0.5 block truncate text-[9.5px] text-white/35">{t('drawer.admin.sub')}</span>
                  </span>
                  {pending > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[9px] font-black text-white">{pending}</span>
                  )}
                  <ChevronLeft size={13} className="shrink-0 text-primary/50" />
                </button>
              )}
            </div>

            <div className="border-t border-white/[0.06] px-4 pt-3">
              <div className="mb-2 flex items-center gap-1.5 rounded-2xl border border-white/[0.07] bg-white/[0.035] p-1.5">
                <Languages size={13} className="mx-1 shrink-0 text-white/45" />
                {[['ar', 'العربية'], ['en', 'English']].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLang(id)}
                    className={`h-8 flex-1 rounded-xl text-[10.5px] font-black transition-colors ${lang === id ? 'bg-primary text-white' : 'text-white/45'}`}
                    style={lang === id ? { boxShadow: '0 6px 16px -8px rgb(var(--neon-rgb) / 0.9)' } : undefined}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="mb-2"><CommunityLinks compact /></div>
              <button
                type="button"
                onClick={() => { onClose(); base44.auth.logout('/login'); }}
                className="mb-1 flex w-full items-center justify-center gap-2 rounded-2xl border border-primary/25 bg-primary/[0.06] px-4 py-3 text-[12px] font-black text-[#ff6b81] active:scale-[0.99]"
              >
                <LogOut size={16} /> {t('drawer.logout')}
              </button>
            </div>
          </motion.aside>
        </>
      )}

      <AccountSheet
        open={accountsOpen}
        onClose={() => setAccountsOpen(false)}
        currentEmail={signedInEmail}
      />
    </AnimatePresence>
  );
}
