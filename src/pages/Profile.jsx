import { useState, useEffect, useMemo } from 'react';
import { toast } from '@/components/ui/use-toast';
import { useNavigate } from 'react-router-dom';
import { BarChart3, ChevronLeft } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { getSection, useLibraryVersion } from '@/lib/storage';
import { calcXP, getRankInfo } from '@/lib/ranks';
import { readAccounts, rememberAccount } from '@/lib/accountsStore';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import ProfileHeader from '@/components/profile/ProfileHeader';
import RankProgress from '@/components/profile/RankProgress';
import ProfileStats from '@/components/profile/ProfileStats';
import ProfileBreakdown from '@/components/profile/ProfileBreakdown';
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

  // ─── الإحصائيات ────────────────────────────────────────────────────────────
  const totalXP = calcXP(anime, manga);
  const rankInfo = getRankInfo(totalXP);

  const completedAnime = anime.filter(a => a.status === 'مكتمل').length;
  const watchingAnime = anime.filter(a => a.status === 'يشاهد حالياً').length;
  const planAnime = anime.filter(a => a.status === 'مشاهدة لاحقاً').length;
  const completedManga = manga.filter(m => m.status === 'مكتمل').length;
  const readingManga = manga.filter(m => m.status === 'يقرأ حالياً').length;
  const planManga = manga.filter(m => m.status === 'قراءة لاحقاً').length;

  const watchedEpisodes = anime.filter(a => a.status === 'مكتمل').reduce((s, a) => s + (a.episodes || 12), 0);
  const watchHours = Math.round((watchedEpisodes * 24) / 60);
  const totalChapters = manga.filter(m => m.status === 'مكتمل').reduce((s, m) => s + (m.chapters || 0), 0);

  const scoredAnime = anime.filter(a => a.score);
  const avgScore = scoredAnime.length ? (scoredAnime.reduce((s, a) => s + a.score, 0) / scoredAnime.length).toFixed(1) : '–';

  const totalWorks = anime.length + manga.length;
  const completedWorks = completedAnime + completedManga;
  const completionPct = totalWorks ? Math.round((completedWorks / totalWorks) * 100) : 0;

  const pieData = [
    { name: 'أنمي مكتمل', value: completedAnime },
    { name: 'أنمي يُشاهد', value: watchingAnime },
    { name: 'مانجا مكتملة', value: completedManga },
    { name: 'مانجا تُقرأ', value: readingManga },
  ].filter(d => d.value > 0);

  const genreMap = {};
  [...anime, ...manga].forEach(item => {
    (item.genre || '').split(',').map(g => g.trim()).filter(Boolean).forEach(g => {
      genreMap[g] = (genreMap[g] || 0) + 1;
    });
  });
  const topGenres = Object.entries(genreMap).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, value]) => ({ name, value }));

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

        <RankProgress
          rank={rankInfo.rank}
          rankIdx={rankInfo.rankIdx}
          levelLabel={rankInfo.levelLabel}
          pct={rankInfo.pct}
          nextRank={rankInfo.nextRank}
          xpInRank={rankInfo.xpInRank}
          xpForNext={rankInfo.xpForNext}
          totalXP={totalXP}
          completedWorks={completedWorks}
        />

        <ProfileStats
          watchHours={watchHours}
          avgScore={avgScore}
          watchedEpisodes={watchedEpisodes}
          totalChapters={totalChapters}
          completionPct={completionPct}
          completedWorks={completedWorks}
          totalWorks={totalWorks}
        />

        <ProfileBreakdown
          pieData={pieData}
          anime={{ total: anime.length, completed: completedAnime, watching: watchingAnime, plan: planAnime }}
          manga={{ total: manga.length, completed: completedManga, watching: readingManga, plan: planManga }}
          topGenres={topGenres}
        />

        {/* لوحة الإحصائيات الكاملة */}
        <button
          onClick={() => navigate('/dashboard')}
          className="w-full flex items-center gap-3 p-3.5 rounded-2xl border border-neon/20 active:scale-[0.99] transition-transform"
          style={{ background: 'rgb(var(--neon-rgb) / 0.05)' }}
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgb(var(--neon-rgb) / 0.12)' }}>
            <BarChart3 size={16} className="text-neon" />
          </div>
          <div className="flex-1 text-right">
            <p className="text-xs font-black text-white">لوحة الإحصائيات</p>
            <p className="text-[9.5px] text-muted-foreground">ساعات المشاهدة والتقدم في رسوم بيانية</p>
          </div>
          <ChevronLeft size={15} className="text-white/25" />
        </button>
      </div>

      <AccountSheet
        open={accountsOpen}
        onClose={() => { setAccountsOpen(false); setAccounts(readAccounts()); }}
        currentEmail={user?.email}
      />
    </div>
  );
}