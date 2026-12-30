/**
 * Multi-Account Switcher
 * Stores account sessions in localStorage (tokens managed by platform auth).
 * Each account is identified by email + display info.
 */
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Plus, Check, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useBackClose } from '@/hooks/useBackClose';

const ACCOUNTS_KEY = 'zord_saved_accounts';

function getSavedAccounts() {
  try { return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]'); } catch { return []; }
}

function saveAccounts(accounts) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function saveCurrentAccount(user) {
  if (!user?.email) return;
  const accounts = getSavedAccounts();
  const idx = accounts.findIndex(a => a.email === user.email);
  const entry = {
    email: user.email,
    name: user.full_name || user.email,
    avatar: user.profile_image || null,
    savedAt: Date.now(),
  };
  if (idx >= 0) accounts[idx] = entry;
  else accounts.push(entry);
  saveAccounts(accounts);
}

export default function MultiAccountSwitcher({ currentUser }) {
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));
  const [managing, setManaging] = useState(false);
  const [accounts, setAccounts] = useState([]);

  useEffect(() => {
    const all = getSavedAccounts();
    setAccounts(all);
    // Auto-save current user
    if (currentUser?.email) saveCurrentAccount(currentUser);
  }, [currentUser]);

  const removeAccount = (email) => {
    const updated = accounts.filter(a => a.email !== email);
    saveAccounts(updated);
    setAccounts(updated);
  };

  const switchAccount = (account) => {
    if (account.email === currentUser?.email) { setOpen(false); return; }
    // Redirect to login pre-filling email hint
    (window.location.href = '/login?add=1');
    setOpen(false);
  };

  const addAccount = () => {
    (window.location.href = '/login?add=1');
  };

  const logout = (email) => {
    removeAccount(email);
    if (email === currentUser?.email) base44.auth.logout('/');
  };

  const initials = (name) => name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';

  return (
    <div className="relative">
      {/* Trigger */}
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/30 bg-[#1c1c1c] text-xs text-white/60 hover:bg-[#242424] transition-all"
      >
        <span>{accounts.length} حساب</span>
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-[70]"
              onClick={() => { setOpen(false); setManaging(false); }}
            />
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute left-0 top-10 z-[71] w-72 rounded-2xl bg-[#1c1c1c] border border-border/30 shadow-2xl overflow-hidden"
              dir="rtl"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-border/20">
                <p className="text-xs font-bold text-white">الحسابات المحفوظة</p>
                <button onClick={() => setManaging(m => !m)} className="text-[10px] text-primary font-bold">
                  {managing ? 'انتهى' : 'إدارة'}
                </button>
              </div>

              {/* Account list */}
              <div className="max-h-64 overflow-y-auto">
                {accounts.map(account => {
                  const isCurrent = account.email === currentUser?.email;
                  return (
                    <div key={account.email} className={`flex items-center gap-3 px-4 py-3 transition-all ${!managing && !isCurrent ? 'cursor-pointer hover:bg-white/5' : ''} ${isCurrent ? 'bg-white/3' : ''}`}
                      onClick={() => !managing && !isCurrent && switchAccount(account)}>
                      {/* Avatar */}
                      <div className="w-10 h-10 rounded-full flex-shrink-0 overflow-hidden flex items-center justify-center bg-[#2a2a2a] border border-border/30">
                        {account.avatar
                          ? <img loading="lazy" decoding="async" src={account.avatar} alt={account.name} className="w-full h-full object-cover" />
                          : <span className="text-sm font-bold text-white/50">{initials(account.name)}</span>
                        }
                      </div>
                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white line-clamp-1">{account.name}</p>
                        <p className="text-[10px] text-muted-foreground line-clamp-1">{account.email}</p>
                      </div>
                      {/* Actions */}
                      {isCurrent && !managing && <Check size={14} className="text-primary flex-shrink-0" />}
                      {managing && (
                        <button
                          onClick={(e) => { e.stopPropagation(); logout(account.email); }}
                          className="text-red-400/60 hover:text-red-400 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Footer actions */}
              <div className="border-t border-border/20">
                <button
                  onClick={addAccount}
                  className="flex items-center gap-3 w-full px-4 py-3 hover:bg-white/5 transition-all"
                >
                  <Plus size={15} className="text-primary" />
                  <span className="text-sm font-bold text-primary">إضافة حساب</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}