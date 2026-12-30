import { sheetTransition } from '@/lib/motion';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Trash2, Plus, X, ShieldCheck, LogIn } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { readAccounts, forgetAccount, switchToAccount } from '@/lib/accountsStore';
import { useLang } from '@/lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

function initials(name) {
  return name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
}

/**
 * جميع الحسابات التي سجّلت الدخول على هذا الجهاز — الضغط على حساب يبدّله فوراً.
 */
export default function AccountSheet({ open, onClose, currentEmail }) {
  useBackClose(open, onClose);
  const { t, dir } = useLang();
  const [accounts, setAccounts] = useState([]);
  const [switching, setSwitching] = useState(null);

  useEffect(() => {
    if (open) setAccounts(readAccounts().sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0)));
  }, [open]);

  const handleSwitch = (account) => {
    if (account.email === currentEmail) { onClose(); return; }
    setSwitching(account.email);
    if (switchToAccount(account.email)) {
      window.location.reload();
      return;
    }
    // حساب بلا جلسة محفوظة (أُضيف من قبل) يحتاج تسجيل دخول مرة واحدة
    (window.location.href = '/login?add=1&from_url=%2Fprofile');
  };

  const handleRemove = (email) => {
    setAccounts(forgetAccount(email));
  };

  const handleSignOut = (email) => {
    setAccounts(forgetAccount(email));
    if (email === currentEmail) base44.auth.logout('/');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[85] flex items-end justify-center"
          dir={dir}
        >
          <div className="absolute inset-0 bg-black/80" onClick={onClose} />

          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={sheetTransition}
            className="zord-sheet relative w-full max-w-md rounded-t-3xl border-t border-border/40 pb-nav-safe"
            style={{ background: '#0a0a0a' }}
          >
            <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border/20">
              <div>
                <p className="text-sm font-black text-white">{t('accounts.title')}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{t('accounts.subtitle')}</p>
              </div>
              <button onClick={onClose} className="p-2 rounded-xl border border-border/30 text-muted-foreground active:scale-95">
                <X size={15} />
              </button>
            </div>

            <div className="max-h-[52vh] overflow-y-auto py-1">
              {accounts.length === 0 && (
                <p className="text-center text-xs text-muted-foreground py-8">{t('accounts.empty')}</p>
              )}

              {accounts.map(account => {
                const isCurrent = account.email === currentEmail;
                return (
                  <div key={account.email} className="flex items-center gap-3 px-4 py-3 border-b border-border/10 last:border-0">
                    <button
                      onClick={() => handleSwitch(account)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-right active:opacity-70 transition-opacity"
                    >
                      <div
                        className="w-11 h-11 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center border"
                        style={{
                          borderColor: isCurrent ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.12)',
                          background: 'rgba(255,255,255,0.05)',
                        }}
                      >
                        {account.avatar
                          ? <img loading="lazy" decoding="async" src={account.avatar} alt={account.name} className="w-full h-full object-cover" />
                          : <span className="text-sm font-black text-white/60">{initials(account.name)}</span>
                        }
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">{account.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{account.email}</p>
                      </div>

                      {isCurrent ? (
                        <span className="flex items-center gap-1 text-[9px] font-black px-2 py-1 rounded-full flex-shrink-0"
                          style={{ background: 'rgb(var(--neon-rgb) / 0.15)', color: 'rgb(var(--neon-rgb))' }}>
                          <Check size={9} /> {t('accounts.current')}
                        </span>
                      ) : (
                        <span className="text-[9px] font-black px-2 py-1 rounded-full flex-shrink-0 flex items-center gap-1"
                          style={{
                            background: account.token ? 'rgb(var(--neon-rgb) / 0.12)' : 'rgba(255,255,255,0.06)',
                            color: account.token ? 'rgb(var(--neon-rgb))' : 'rgba(255,255,255,0.45)',
                          }}>
                          {account.token ? <ShieldCheck size={9} /> : <LogIn size={9} />}
                          {account.token ? t('accounts.ready') : t('accounts.signIn')}
                        </span>
                      )}
                    </button>

                    {!isCurrent && (
                      <button
                        onClick={() => handleRemove(account.email)}
                        disabled={switching === account.email}
                        className="p-2 text-white/25 hover:text-red-400 active:scale-95 transition-colors flex-shrink-0"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="border-t border-border/20 px-4 py-3 space-y-2">
              <button
                onClick={() => (window.location.href = '/login?add=1&from_url=%2Fprofile')}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl text-xs font-black text-black active:scale-[0.99] transition-transform"
                style={{ background: 'rgb(var(--neon-rgb))' }}
              >
                <Plus size={14} /> {t('accounts.addAnother')}
              </button>
              {currentEmail && (
                <button
                  onClick={() => handleSignOut(currentEmail)}
                  className="w-full py-2.5 rounded-2xl text-[11px] font-bold text-red-400 border border-red-500/20 bg-red-500/5 active:scale-[0.99] transition-transform"
                >
                  {t('accounts.signOut')}
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}