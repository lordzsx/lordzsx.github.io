import { useState, useEffect, useMemo } from 'react';
import { toast } from '@/components/ui/use-toast';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { getSection, useLibraryVersion } from '@/lib/storage';
import { calcXP, getRankInfo } from '@/lib/ranks';
import { readAccounts, rememberAccount } from '@/lib/accountsStore';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import ProfileHeader from '@/components/profile/ProfileHeader';
import AccountSheet from '@/components/accounts/AccountSheet';
import ProfileShelves from '@/components/profile/ProfileShelves';

const ROLE_LABELS = { admin: 'مدير', user: 'عضو' };

export default function Profile() {
  const navigate = useNavigate();
  useScrollRestoration('profile');
  const [user, setUser] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [accounts, setAccounts] = useState(() => readAccounts());

  const libVersion = useLibraryVersion();
  const anime = useMemo(() => getSection('anime'), [libVersion]);
  const manga = useMemo(() => getSection('manga'), [libVersion]);

  useEffect(() => {
    base44.auth.me()
      .then(u => {
        setUser(u);
        setAccounts(rememberAccount(u));
      })
      .catch(() => {});
  }, []);

  const totalXP = calcXP(anime, manga);
  const rankInfo = getRankInfo(totalXP);

  // ─── إجراءات الحساب ────────────────────────────────────────────────────────
  const handleRename = async (name) => {
    const clean = String(name || '').trim().slice(0, 80);
    if (!clean) { toast({ title: 'الاسم لا يمكن أن يكون فارغاً' }); return; }
    setUser(u => ({ ...u, full_name: clean })); // show the new name immediately
    try {
      await base44.auth.updateMe({ full_name: clean });
      toast({ title: 'تم حفظ الاسم' });
    } catch {
      toast({ title: 'تعذّر حفظ الاسم، حاول مرة أخرى' });
    }
  };

  const handlePhoto = async (file) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type || '')) { toast({ title: 'اختر صورة (PNG أو JPG أو WEBP أو GIF)' }); return; }
    if (file.size > 5 * 1024 * 1024) { toast({ title: 'الصورة أكبر من 5 ميغابايت' }); return; }
    setUploadingPhoto(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      await base44.auth.updateMe({ profile_image: file_url });
      setUser(u => ({ ...u, profile_image: file_url }));
      setAccounts(rememberAccount({ ...user, profile_image: file_url }));
      toast({ title: 'تم تحديث الصورة' });
    } catch {
      toast({ title: 'تعذّر رفع الصورة، حاول مرة أخرى' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir="rtl">
      <ProfileHeader
        user={user}
        rank={rankInfo.rank}
        levelLabel={rankInfo.levelLabel}
        roleLabel={user?.role ? (ROLE_LABELS[user.role] || user.role) : null}
        accountsCount={accounts.length}
        accounts={accounts}
        onOpenAccounts={() => setAccountsOpen(true)}
        onRename={handleRename}
        onUploadPhoto={handlePhoto}
        uploadingPhoto={uploadingPhoto}
      />

      <div className="px-3.5 pt-4 max-w-xl mx-auto space-y-2.5">
        <ProfileShelves anime={anime} manga={manga} />
      </div>

      <AccountSheet
        open={accountsOpen}
        onClose={() => { setAccountsOpen(false); setAccounts(readAccounts()); }}
        currentEmail={user?.email}
      />
    </div>
  );
}