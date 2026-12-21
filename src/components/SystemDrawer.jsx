import { useState, useEffect } from 'react';
import CommunityLinks from '@/components/community/CommunityLinks';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { X, Clock, ChevronLeft, Flame, UserCircle, Shield, Users, Info, LogOut, Settings as SettingsIcon, Languages } from 'lucide-react';
import { canAccessAdmin } from '@/lib/auditLog';
import { base44 } from '@/api/base44Client';
import { readAccounts } from '@/lib/accountsStore';
import AccountSheet from '@/components/accounts/AccountSheet';
import { useLang } from '@/lib/i18n';

// Static (path, labelKey, subKey) rows -- translated with t() at render time.
const DRAWER_ITEMS = [
  { path: '/profile', icon: UserCircle, labelKey: 'drawer.nav.profile', subKey: 'drawer.nav.profile.sub' },
  { path: '/settings', icon: SettingsIcon, labelKey: 'drawer.nav.settings', subKey: 'drawer.nav.settings.sub' },
  { path: '/chrono', icon: Flame, label: 'Chrono Drop', subKey: 'drawer.nav.chrono.sub' },
  { path: '/activity', icon: Clock, labelKey: 'drawer.nav.activity', subKey: 'drawer.nav.activity.sub' },
  { path: '/about', icon: Info, labelKey: 'drawer.nav.about', subKey: 'drawer.nav.about.sub' },
];

export default function SystemDrawer({ open, onClose }) {
  const { t, lang, setLang } = useLang();
  const location = useLocation();
  const [isAdmin, setIsAdmin] = useState(false);
  const [pending, setPending] = useState(0);
  const [email, setEmail] = useState(null);
  const [accountsOpen, setAccountsOpen] = useState(false);

  useEffect(() => {
    (async () => {
      const a = await canAccessAdmin();
      setIsAdmin(a);
      try { const me = await base44.auth.me(); setEmail(me?.email || null); } catch {}
      if (a) {
        const r = await base44.entities.PermissionRequest.filter({ status: 'pending' }, '-created_date', 100).catch(() => []);
        setPending(r.length);
      }
    })();
  }, []);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={(_, info) => { if (info.offset.x > 80) onClose(); }}
            className="fixed top-0 right-0 bottom-0 w-72 z-50 flex flex-col"
            style={{ background: 'rgba(0,0,0,0.97)', borderLeft: '1px solid rgba(220,20,60,0.2)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-12 pb-6 border-b border-border/20">
              <div>
                <p className="text-xl font-black"><span style={{ color: "#fff" }}>My </span><span style={{ color: "#DC143C" }}>Zord</span></p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{t('drawer.system')}</p>
              </div>
              <button
                onClick={onClose}
                className="w-9 h-9 rounded-xl bg-muted/20 flex items-center justify-center"
              >
                <X size={16} className="text-muted-foreground" />
              </button>
            </div>

            {/* Profile Button */}
            <Link
              to="/profile"
              onClick={onClose}
              className="mx-5 mt-4 mb-2 p-3 rounded-2xl border flex items-center gap-3 hover:opacity-80 transition-opacity"
              style={{ borderColor: 'rgba(220,20,60,0.3)', background: 'rgba(220,20,60,0.07)' }}
            >
              <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(220,20,60,0.2)', border: '2px solid #DC143C' }}>
                <UserCircle size={20} style={{ color: '#DC143C' }} />
              </div>
              <div>
                <p className="text-xs font-black text-foreground">{t('drawer.nav.profile')}</p>
                <p className="text-[10px]" style={{ color: '#DC143C' }}>{t('drawer.profileStats')}</p>
              </div>
              <ChevronLeft size={12} className="text-muted-foreground/30 mr-auto" />
            </Link>

            {/* Account switch — all accounts signed in on this device */}
            <button
              onClick={() => { onClose(); setAccountsOpen(true); }}
              className="mx-5 mb-2 px-3 py-2.5 rounded-2xl border border-border/30 flex items-center gap-2 active:scale-[0.99] transition-transform"
              style={{ background: 'rgba(255,255,255,0.04)' }}
            >
              <Users size={13} className="text-white/60" />
              <span className="text-[11px] font-bold text-white/80 flex-1 text-right">{t('drawer.switchAccount')}</span>
              <span className="text-[9.5px] font-black px-1.5 py-0.5 rounded-full"
                style={{ background: 'rgb(var(--neon-rgb) / 0.12)', color: 'rgb(var(--neon-rgb))' }}>
                {readAccounts().length}
              </span>
            </button>

            {/* Account language — also persisted to the account by setLang */}
            <div className="mx-5 mb-2 flex items-center gap-1.5 rounded-2xl border border-border/30 bg-white/[0.04] p-1.5">
              <Languages size={14} className="mx-1 text-white/55" />
              {[['ar', 'العربية'], ['en', 'English']].map(([id, label]) => (
                <button key={id} onClick={() => setLang(id)}
                  className={`flex-1 h-8 rounded-xl text-[11px] font-black transition-colors ${lang === id ? 'bg-neon text-black' : 'text-white/60'}`}>
                  {label}
                </button>
              ))}
            </div>

            {/* Nav Items */}
            <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-1">
              {DRAWER_ITEMS.map((item) => {
                const Icon = item.icon;
                const path = item.path.split('#')[0];
                const isActive = location.pathname === path && (
                  !item.activeHash || location.hash === item.activeHash ||
                  (item.activeHash === '#about' && !location.hash)
                );
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={onClose}
                    className={`flex items-center gap-3 px-4 py-3 rounded-2xl transition-all group ${
                      isActive ? 'border' : 'hover:bg-muted/10'
                    }`}
                    style={isActive ? { background: 'rgba(220,20,60,0.1)', borderColor: 'rgba(220,20,60,0.3)' } : {}}
                  >
                    <Icon size={18} style={{ color: isActive ? '#DC143C' : undefined }} className={!isActive ? 'text-muted-foreground group-hover:text-foreground' : ''} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-bold ${isActive ? '' : 'text-foreground'}`} style={isActive ? { color: '#DC143C' } : {}}>
                        {item.labelKey ? t(item.labelKey) : item.label}
                      </p>
                      <p className="text-[10px] text-muted-foreground">{item.subKey ? t(item.subKey) : item.sub}</p>
                    </div>
                    <ChevronLeft size={12} className="text-muted-foreground/30" />
                  </Link>
                );
              })}
              {isAdmin && (
                <Link
                  to="/admin"
                  onClick={onClose}
                  className="flex items-center gap-3 px-4 py-3 rounded-2xl transition-all hover:bg-muted/10 mt-2"
                  style={{ background: 'rgba(220,20,60,0.08)', border: '1px solid rgba(220,20,60,0.3)' }}
                >
                  <Shield size={18} style={{ color: '#DC143C' }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold" style={{ color: '#DC143C' }}>{t('drawer.admin')}</p>
                    <p className="text-[10px] text-muted-foreground">{t('drawer.admin.sub')}</p>
                  </div>
                  {pending > 0 && (
                    <span className="bg-red-500 text-white text-[9px] font-black rounded-full min-w-5 h-5 flex items-center justify-center px-1.5">{pending}</span>
                  )}
                  <ChevronLeft size={12} className="text-muted-foreground/30" />
                </Link>
              )}
            </nav>

            <div className="mx-5 mb-3"><CommunityLinks compact /></div>

            {/* Logout */}
            <button
              onClick={() => { onClose(); base44.auth.logout('/login'); }}
              className="mx-5 mb-5 px-4 py-3 rounded-2xl border flex items-center gap-3 text-sm font-bold"
              style={{ borderColor: 'rgba(220,20,60,0.3)', color: '#ff6b81', background: 'rgba(220,20,60,0.06)', marginBottom: 'calc(var(--safe-bottom) + 20px)' }}
            >
              <LogOut size={18} /> {t('drawer.logout')}
            </button>
          </motion.div>
        </>
      )}

      <AccountSheet
        open={accountsOpen}
        onClose={() => setAccountsOpen(false)}
        currentEmail={email}
      />
    </AnimatePresence>
  );
}