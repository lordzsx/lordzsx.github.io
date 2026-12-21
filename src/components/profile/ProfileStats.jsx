import { motion } from 'framer-motion';
import { Clock, Star, Tv, BookOpen, BarChart3 } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/** Quick library numbers plus a completion bar for the profile page. */
export default function ProfileStats({ watchHours, avgScore, watchedEpisodes, totalChapters, completionPct, completedWorks, totalWorks }) {
  const { t } = useLang();
  const cells = [
    { icon: Clock,    label: t('profile.stats.watchHours'), value: watchHours,      color: 'rgb(var(--neon-rgb))' },
    { icon: Star,     label: t('profile.stats.avgScore'),   value: avgScore,        color: '#FBBF24' },
    { icon: Tv,       label: t('profile.stats.episodes'),   value: watchedEpisodes, color: '#60A5FA' },
    { icon: BookOpen, label: t('profile.stats.chapters'),   value: totalChapters,   color: '#F472B6' },
  ];

  return (
    <section className="rounded-3xl border border-border/40 bg-card/70 p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-black text-foreground">
          <BarChart3 size={15} className="text-neon" /> {t('profile.stats.title')}
        </h3>
        <span className="rounded-full border border-neon/25 bg-neon/10 px-2 py-0.5 text-[10px] font-black text-neon">
          {completionPct}%
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {cells.map((c, i) => (
          <motion.div
            key={c.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            className="rounded-2xl border border-border/25 bg-background/60 p-3"
          >
            <c.icon size={14} style={{ color: c.color }} className="mb-1.5" />
            <p className="text-xl font-black tabular-nums" style={{ color: c.color }}>{c.value}</p>
            <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">{c.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="mt-3 rounded-2xl border border-border/25 bg-background/60 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold text-muted-foreground">{t('profile.stats.completion')}</p>
          <p className="text-sm font-black text-neon tabular-nums">{completionPct}%</p>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${completionPct}%` }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="h-full rounded-full bg-neon"
            style={{ boxShadow: '0 0 10px rgb(var(--neon-rgb) / 0.45)' }}
          />
        </div>
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          {t('profile.stats.completedOf', { done: completedWorks, total: totalWorks })}
        </p>
      </div>
    </section>
  );
}
