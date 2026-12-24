import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, KeyRound, LogOut, Shield, Trash2, UserX } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import PermissionRequestModal from '@/components/admin/PermissionRequestModal';
import { clearPin } from '@/components/PinLock';
import { useLang } from '@/lib/i18n';
import { clearUserData, saveData } from '@/lib/storage';
import { Group, LinkRow, softButton } from './ui';

export function AccountSettings({ isAdmin }) {
  const { t } = useLang();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Group>
        <LinkRow id="setting-settings.account.requestPermission" icon={KeyRound} label={t('settings.account.requestPermission')} sub={t('settings.account.requestPermissionSub')} onClick={() => setAsking(true)} />
        {isAdmin && (
          <LinkRow id="setting-settings.account.adminPanel" icon={Shield} label={t('settings.account.adminPanel')} sub={t('settings.account.adminPanelSub')}
            data-route="/admin" onClick={() => navigate('/admin')} />
        )}
      </Group>
      <Group>
        <LinkRow id="setting-settings.account.logout" icon={LogOut} tone="text-red-400" chevron={false} label={t('settings.account.logout')} sub={t('settings.account.logoutSub')} onClick={() => base44.auth.logout('/')} />
      </Group>
      <PermissionRequestModal open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

const dangerButton = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-red-600 px-4 text-[13px] font-bold text-white hover:bg-red-700 disabled:opacity-40';

// Wipe all local data tied to this account (prefs + library sections + PIN)
function wipeLocalAccountData() {
  try {
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith('zord_') || k.startsWith('user_')) localStorage.removeItem(k);
    });
    clearUserData();
    clearPin();
  } catch { /* storage blocked */ }
}

export function DangerSettings() {
  const { t } = useLang();
  const [clearing, setClearing] = useState(false);
  const [step, setStep] = useState(0); // delete account: 1 = warning, 2 = type DELETE
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const goTo = (n) => { setStep(n); setTyped(''); setError(''); };

  const clearAll = () => {
    saveData({ anime: [], manga: [], characters: [], favorites: [], gameProgress: [] });
    window.location.reload();
  };
  const deleteAccount = async () => {
    if (typed !== 'DELETE') return;
    setDeleting(true);
    setError('');
    try {
      const res = await base44.functions.invoke('delete-account');
      const data = res?.data ?? res;
      if (!data || data.success === false) throw new Error(data?.error || 'failed');
      // Remote delete succeeded → wipe local + sign out
      wipeLocalAccountData();
      base44.auth.logout('/');
    } catch {
      setDeleting(false);
      setError(t('settings.danger.deleteAccountFailed'));
    }
  };

  return (
    <>
      <Group className="[&>div]:border-red-500/30">
        {!clearing ? (
          <LinkRow id="setting-settings.danger.clearAll" icon={Trash2} tone="text-red-400" label={t('settings.danger.clearAll')} sub={t('settings.danger.irreversible')} onClick={() => setClearing(true)} />
        ) : (
          <div className="space-y-4 px-4 py-4">
            <p className="text-sm text-red-300">{t('settings.danger.clearAllConfirm')}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setClearing(false)} className={softButton}>{t('settings.cancel')}</button>
              <button type="button" onClick={clearAll} className={dangerButton}>{t('settings.danger.confirmYes')}</button>
            </div>
          </div>
        )}
      </Group>

      <Group className="[&>div]:border-red-500/30">
        {step === 0 && (
          <LinkRow id="setting-settings.danger.deleteAccount" icon={UserX} tone="text-red-400" label={t('settings.danger.deleteAccount')} sub={t('settings.danger.deleteAccountSub')} onClick={() => goTo(1)} />
        )}
        {step === 1 && (
          <div className="space-y-4 px-4 py-4">
            <p className="text-sm font-bold text-red-400">{t('settings.danger.deleteAccountWarningTitle')}</p>
            <p className="text-[13px] leading-6 text-muted-foreground">{t('settings.danger.deleteAccountWarningBody')}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => goTo(0)} className={softButton}>{t('settings.cancel')}</button>
              <button type="button" onClick={() => goTo(2)} className={dangerButton}>{t('settings.danger.proceed')}</button>
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-4 px-4 py-4">
            <p className="text-[13px] text-muted-foreground">{t('settings.danger.typeToConfirm')} <bdi className="font-black tracking-widest text-red-400">DELETE</bdi></p>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} disabled={deleting} placeholder="DELETE" dir="ltr" aria-label={t('settings.danger.typeToConfirm')}
              className="h-11 w-full rounded-xl border border-border bg-background px-3 text-center text-sm font-bold tracking-widest text-foreground outline-none focus:border-red-500/60" />
            {error && <p role="alert" className="text-center text-xs text-red-400">{error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => goTo(0)} disabled={deleting} className={softButton}>{t('settings.cancel')}</button>
              <button type="button" onClick={deleteAccount} disabled={deleting || typed !== 'DELETE'} className={dangerButton}>
                {deleting ? <Loader2 size={16} className="animate-spin" /> : t('settings.danger.deleteButton')}
              </button>
            </div>
          </div>
        )}
      </Group>
    </>
  );
}
