import { motion } from 'framer-motion';
import { Clock, Star, Tv, BookOpen } from 'lucide-react';

/**
 * ملخص سريع + نسبة الإتمام في الملف الشخصي.
 */
export default function ProfileStats({ watchHours, avgScore, watchedEpisodes, totalChapters, completionPct, completedWorks, totalWorks }) {
  const cells = [
    { icon: Clock,    label: 'ساعات المشاهدة', value: watchHours,      color: '#60A5FA' },
    { icon: Star,     label: 'متوسط التقييم',   value: avgScore,        color: '#FBBF24' },
    { icon: Tv,       label: 'حلقات مشاهَدة',  value: watchedEpisodes, color: '#F43F5E' },
    { icon: BookOpen, label: 'فصول مقروءة',     value: totalChapters,   color: 'rgb(var(--neon-rgb))' },
  ];

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        {cells.map(c => (
          <div key={c.label} className="rounded-2xl p-3.5 border border-border/25" style={{ background: '#0b0b0b' }}>
            <c.icon size={14} style={{ color: c.color }} className="mb-1.5" />
            <p className="text-xl font-black tabular-nums" style={{ color: c.color }}>{c.value}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl p-4 border border-border/25" style={{ background: '#0b0b0b' }}>
        <div className="flex items-center justify-between mb-2">
          <p className="text-[11px] font-bold text-muted-foreground">نسبة الإتمام</p>
          <p className="text-sm font-black" style={{ color: 'rgb(var(--neon-rgb))' }}>{completionPct}%</p>
        </div>
        <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.07)' }}>
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${completionPct}%` }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="h-full rounded-full"
            style={{ background: 'rgb(var(--neon-rgb))', boxShadow: '0 0 8px rgb(var(--neon-rgb) / 0.45)' }}
          />
        </div>
        <p className="text-[10px] text-muted-foreground mt-1.5">{completedWorks} مكتمل من أصل {totalWorks}</p>
      </div>
    </>
  );
}