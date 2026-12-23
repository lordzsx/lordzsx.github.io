import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Clock, Trophy, Layers, Star, Tv, BookOpen, TrendingUp } from 'lucide-react';
import { getSection, useLibraryVersion } from '@/lib/storage';
import { calcXP, getRankInfo } from '@/lib/ranks';
import RankProgress from '@/components/profile/RankProgress';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import {
  PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
} from 'recharts';
import { useLang } from '@/lib/i18n';

const ANIME_COLOR = '#DC143C';
const MANGA_COLOR = '#60A5FA';
const TRACK = 'rgba(255,255,255,0.08)';

function pct(part, total) {
  return total ? Math.round((part / total) * 100) : 0;
}

/** حلقة تقدم بمحاذاة المركز. */
function ProgressRing({ value, color, label, icon: Icon }) {
  const data = [
    { key: 'done', value: value },
    { key: 'rest', value: Math.max(0, 100 - value) },
  ];
  return (
    <div className="rounded-2xl p-3 border border-border/25" style={{ background: '#0b0b0b' }}>
      <div className="flex items-center gap-1.5 mb-1.5">
        <Icon size={12} style={{ color }} />
        <span className="text-[10.5px] font-black text-foreground">{label}</span>
      </div>
      <div className="relative w-full aspect-square max-h-[104px] mx-auto">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              cx="50%" cy="50%"
              innerRadius="62%" outerRadius="94%"
              startAngle={90} endAngle={-270}
              stroke="none"
              isAnimationActive
            >
              <Cell fill={color} />
              <Cell fill={TRACK} />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-lg font-black tabular-nums" style={{ color }}>{value}%</span>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { t, dir } = useLang();
  useScrollRestoration('dashboard');

  // Re-read whenever any status/category edit happens anywhere in the app --
  // these used to be computed once at mount and never again, so the whole
  // dashboard (ranks, charts, counts) went stale the moment something
  // changed without a full page reload.
  const libVersion = useLibraryVersion();
  const anime = useMemo(() => getSection('anime'), [libVersion]);
  const manga = useMemo(() => getSection('manga'), [libVersion]);
  const favorites = useMemo(() => getSection('favorites'), [libVersion]);

  const stats = useMemo(() => {
    const eps = (a) => Number(a.episodes) || 12;
    const chaps = (m) => Number(m.chapters) || 0;

    const doneAnime = anime.filter(a => a.status === 'مكتمل');
    const liveAnime = anime.filter(a => a.status === 'يشاهد حالياً');
    const planAnime = anime.filter(a => a.status === 'مشاهدة لاحقاً');
    const holdAnime = anime.filter(a => a.status === 'معلّق');

    const doneManga = manga.filter(m => m.status === 'مكتمل');
    const liveManga = manga.filter(m => m.status === 'يقرأ حالياً');
    const planManga = manga.filter(m => m.status === 'قراءة لاحقاً');
    const holdManga = manga.filter(m => m.status === 'معلّق');

    // الحلقات المشاهدة: المكتملة كاملة + نصف حلقات الأعمال الجارية (تقديري)
    const watchedEpisodes =
      doneAnime.reduce((s, a) => s + eps(a), 0) +
      liveAnime.reduce((s, a) => s + Math.round(eps(a) / 2), 0);
    const watchHours = Math.round((watchedEpisodes * 24) / 60); // 24 دقيقة/حلقة

    const readChapters =
      doneManga.reduce((s, m) => s + chaps(m), 0) +
      liveManga.reduce((s, m) => s + Math.round(chaps(m) / 2), 0);

    const scored = [...anime, ...manga].filter(i => i.score);
    const avgScore = scored.length ? (scored.reduce((s, i) => s + i.score, 0) / scored.length).toFixed(1) : '–';

    const genreMap = {};
    [...anime, ...manga].forEach(item => {
      (item.genre || '').split(',').map(g => g.trim()).filter(Boolean).forEach(g => {
        genreMap[g] = (genreMap[g] || 0) + 1;
      });
    });
    const genres = Object.entries(genreMap).sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([name, value]) => ({ name, value }));

    return {
      totalAnime: anime.length, totalManga: manga.length,
      doneAnime: doneAnime.length, liveAnime: liveAnime.length,
      planAnime: planAnime.length, holdAnime: holdAnime.length,
      doneManga: doneManga.length, liveManga: liveManga.length,
      planManga: planManga.length, holdManga: holdManga.length,
      watchedEpisodes, watchHours, readChapters, avgScore,
      favorites: favorites.length, genres,
      totalWorks: anime.length + manga.length,
      completedWorks: doneAnime.length + doneManga.length,
    };
  }, [anime, manga, favorites]);

  const animePct = pct(stats.doneAnime, stats.totalAnime);
  const mangaPct = pct(stats.doneManga, stats.totalManga);

  const statusData = [
    { name: t('dashboard.status.done'), anime: stats.doneAnime, manga: stats.doneManga },
    { name: t('dashboard.status.live'), anime: stats.liveAnime, manga: stats.liveManga },
    { name: t('dashboard.status.plan'), anime: stats.planAnime, manga: stats.planManga },
    { name: t('dashboard.status.hold'), anime: stats.holdAnime, manga: stats.holdManga },
  ];

  const kpis = [
    { icon: Clock,  label: t('dashboard.kpi.watchHours'), value: stats.watchHours, sub: t('dashboard.kpi.episodes', { n: stats.watchedEpisodes }), color: 'rgb(var(--neon-rgb))' },
    { icon: Trophy, label: t('dashboard.kpi.completedWorks'), value: stats.completedWorks, sub: t('dashboard.kpi.ofWorks', { n: stats.totalWorks }), color: '#FBBF24' },
    { icon: Layers, label: t('dashboard.kpi.readChapters'), value: stats.readChapters, sub: t('dashboard.kpi.manga'), color: MANGA_COLOR },
    { icon: Star,   label: t('dashboard.kpi.avgScore'), value: stats.avgScore, sub: t('dashboard.kpi.favorites', { n: stats.favorites }), color: ANIME_COLOR },
  ];

  const rankXP = calcXP(getSection('anime'), getSection('manga'));
  const rankInfo = getRankInfo(rankXP);
  const empty = stats.totalAnime === 0 && stats.totalManga === 0;

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="px-3.5 pt-4 max-w-3xl lg:max-w-5xl mx-auto space-y-2.5">

        {/* العنوان */}
        <div className="px-1">
          <h1 className="text-lg font-black text-white">{t('dashboard.title')}</h1>
          <p className="text-[10.5px] text-muted-foreground mt-0.5">{t('dashboard.subtitle')}</p>
        </div>

        {/* المستوى والرتبة (منقول من الملف الشخصي) */}
        <RankProgress
          rank={rankInfo.rank}
          rankIdx={rankInfo.rankIdx}
          levelLabel={rankInfo.levelLabel}
          pct={rankInfo.pct}
          nextRank={rankInfo.nextRank}
          xpInRank={rankInfo.xpInRank}
          xpForNext={rankInfo.xpForNext}
          totalXP={rankXP}
          completedWorks={stats.completedWorks}
        />

        {/* ساعات المشاهدة */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-4 border border-neon/25"
          style={{ background: 'linear-gradient(135deg, rgb(var(--neon-rgb) / 0.10) 0%, rgba(0,0,0,0) 60%), #0b0b0b' }}
        >
          <div className="flex items-center gap-2 mb-1">
            <Clock size={13} className="text-neon" />
            <span className="text-[10.5px] font-black text-neon">{t('dashboard.totalWatchHours')}</span>
          </div>
          <div className="flex items-end gap-2">
            <p className="text-4xl font-black text-white tabular-nums leading-none">{stats.watchHours}</p>
            <span className="text-xs font-bold text-muted-foreground mb-1">{t('dashboard.hourUnit')}</span>
          </div>
          <p className="text-[9.5px] text-muted-foreground/70 mt-1.5">
            {t('dashboard.watchEstimate', { n: stats.watchedEpisodes })}
          </p>
        </motion.div>

        {/* المؤشرات */}
        <div className="grid grid-cols-2 gap-2.5">
          {kpis.map((k, i) => (
            <motion.div
              key={k.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="rounded-2xl p-3.5 border border-border/25"
              style={{ background: '#0b0b0b' }}
            >
              <k.icon size={14} style={{ color: k.color }} className="mb-1.5" />
              <p className="text-xl font-black tabular-nums" style={{ color: k.color }}>{k.value}</p>
              <p className="text-[10px] font-bold text-foreground/80 mt-0.5">{k.label}</p>
              <p className="text-[9px] text-muted-foreground/60">{k.sub}</p>
            </motion.div>
          ))}
        </div>

        {/* نسب التقدم */}
        <div className="rounded-2xl p-3.5 border border-border/25" style={{ background: '#0b0b0b' }}>
          <div className="flex items-center gap-1.5 mb-2.5">
            <TrendingUp size={12} className="text-neon" />
            <span className="text-[11px] font-black text-foreground">{t('dashboard.completionRate')}</span>
            <span className="text-[9px] text-muted-foreground/60 mr-auto">
              {t('dashboard.ofWorksCount', { done: stats.completedWorks, total: stats.totalWorks })}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <ProgressRing value={animePct} color={ANIME_COLOR} label={`${t('dashboard.anime')} · ${stats.doneAnime}/${stats.totalAnime}`} icon={Tv} />
            <ProgressRing value={mangaPct} color={MANGA_COLOR} label={`${t('dashboard.manga')} · ${stats.doneManga}/${stats.totalManga}`} icon={BookOpen} />
          </div>
        </div>

        {/* مقارنة الحالات */}
        <div className="rounded-2xl p-3.5 border border-border/25" style={{ background: '#0b0b0b' }}>
          <p className="text-[11px] font-black text-foreground mb-2">{t('dashboard.statusDistribution')}</p>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData} margin={{ top: 4, right: 0, left: -22, bottom: 0 }} barGap={3}>
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#777' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: '#777' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{ background: '#111', border: '1px solid #262626', borderRadius: 10, fontSize: 11 }}
                  itemStyle={{ color: '#eee' }}
                />
                <Legend wrapperStyle={{ fontSize: 9.5, paddingTop: 4 }} />
                <Bar dataKey="anime" name={t('dashboard.anime')} fill={ANIME_COLOR} radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="manga" name={t('dashboard.manga')} fill={MANGA_COLOR} radius={[3, 3, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* أكثر التصنيفات */}
        {stats.genres.length > 0 && (
          <div className="rounded-2xl p-4 border border-border/25" style={{ background: '#0b0b0b' }}>
            <p className="text-[11px] font-black text-foreground mb-3">{t('dashboard.topGenres')}</p>
            <div className="space-y-2">
              {stats.genres.map((g, i) => (
                <div key={g.name} className="flex items-center gap-2">
                  <span className="text-[9.5px] text-muted-foreground/60 w-3 tabular-nums">{i + 1}</span>
                  <span className="text-[10.5px] text-foreground flex-1 truncate">{g.name}</span>
                  <div className="w-20 h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.07)' }}>
                    <div className="h-full rounded-full" style={{ width: `${(g.value / stats.genres[0].value) * 100}%`, background: 'rgb(var(--neon-rgb))' }} />
                  </div>
                  <span className="text-[9.5px] font-bold text-neon w-4 text-left tabular-nums">{g.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {empty && (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-2">
            <Layers size={22} className="text-muted-foreground/30" />
            <p className="text-xs text-muted-foreground">{t('dashboard.empty')}</p>
          </div>
        )}
      </div>
    </div>
  );
}