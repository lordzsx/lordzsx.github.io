import { useState, useEffect, useMemo } from 'react';
import { toast } from '@/components/ui/use-toast';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { getSection, useLibraryVersion } from '@/lib/storage';
import { unitsOf } from '@/lib/libraryStats';
import { useRatings } from '@/lib/ratings';
import { averageOf } from '@/lib/ratingsCore';
import { getMarks } from '@/lib/readMarks';
import { workKey } from '@/lib/sameWork';
import { calcXP, getRankInfo } from '@/lib/ranks';
import { readAccounts, rememberAccount } from '@/lib/accountsStore';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import ProfileHeader from '@/components/profile/ProfileHeader';
import ProfileStats from '@/components/profile/ProfileStats';
import RecapTeaser from '@/components/home/RecapTeaser';
import AccountSheet from '@/components/accounts/AccountSheet';
import ProfileShelves from '@/components/profile/ProfileShelves';
import { useLang } from '@/lib/i18n';
import { ChevronLeft } from 'lucide-react';

export default function Profile() {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const ROLE_LABELS = { admin: t('profile.role.admin'), user: t('profile.role.user') };
  useScrollRestoration('profile');
  const [user, setUser] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [accounts, setAccounts] = useState(() => readAccounts());

  const libVersion = useLibraryVersion();
  const anime = useMemo(() => getSection('anime'), [libVersion]);
  const manga = useMemo(() => getSection('manga'), [libVersion]);
  const ratings = useRatings();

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

  const stats = useMemo(() => {
    const doneAnime = anime.filter(a => a.status === 'مكتمل');
    const doneManga = manga.filter(m => m.status === 'مكتمل');
    const watchedEpisodes = unitsOf(anime, 'episodes', (i) => getMarks('anime', workKey(i)).size);
    const totalChapters = unitsOf(manga, 'chapters', (i) => getMarks('manga', workKey(i)).size);
    const totalWorks = anime.length + manga.length;
    const completedWorks = doneAnime.length + doneManga.length;
    return {
      watchHours: Math.round((watchedEpisodes * 24) / 60),
      avgScore: averageOf(ratings) || '–',
      watchedEpisodes,
      totalChapters,
      totalWorks,
      completedWorks,
      completionPct: totalWorks ? Math.round((completedWorks / totalWorks) * 100) : 0,
    };
  }, [anime, manga, ratings]);

  // ─── إجراءات الحساب ────────────────────────────────────────────────────────
  const handleRename = async (name) => {
    const clean = String(name || '').trim().slice(0, 80);
    if (!clean) { toast({ title: t('profile.nameEmptyError') }); return; }
    setUser(u => ({ ...u, full_name: clean })); // show the new name immediately
    try {
      await base44.auth.updateMe({ full_name: clean });
      toast({ title: t('profile.nameSaved') });
    } catch {
      toast({ title: t('profile.nameSaveFailed') });
    }
  };

  const handlePhoto = async (file) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type || '')) { toast({ title: t('profile.photoTypeError') }); return; }
    if (file.size > 5 * 1024 * 1024) { toast({ title: t('profile.photoSizeError') }); return; }
    setUploadingPhoto(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      await base44.auth.updateMe({ profile_image: file_url });
      setUser(u => ({ ...u, profile_image: file_url }));
      setAccounts(rememberAccount({ ...user, profile_image: file_url }));
      toast({ title: t('profile.photoUpdated') });
    } catch {
      toast({ title: t('profile.photoUploadFailed') });
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <ProfileHeader
        user={user}
        rank={rankInfo.rank}
        levelLabel={rankInfo.levelLabel}
        rankPct={rankInfo.pct}
        totalXP={totalXP}
        roleLabel={user?.role ? (ROLE_LABELS[user.role] || user.role) : null}
        accountsCount={accounts.length}
        accounts={accounts}
        onOpenAccounts={() => setAccountsOpen(true)}
        onRename={handleRename}
        onUploadPhoto={handlePhoto}
        uploadingPhoto={uploadingPhoto}
      />

      <div className="px-3.5 pt-4 max-w-xl mx-auto space-y-3 lg:max-w-[1300px] lg:px-6">
        <RecapTeaser />
        <ProfileStats {...stats} />
        <div className="flex items-center justify-between px-1 pt-0.5">
          <h2 className="text-sm font-black text-foreground">{t('profile.libraryTitle')}</h2>
          <button onClick={() => navigate('/library')} className="flex items-center gap-0.5 text-[11px] font-bold text-muted-foreground hover:text-foreground">
            {t('profile.viewAll')} <ChevronLeft size={13} />
          </button>
        </div>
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