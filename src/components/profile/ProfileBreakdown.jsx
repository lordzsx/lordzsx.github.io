import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { Tv, BookOpen, TrendingUp } from 'lucide-react';
import { useLang } from '@/lib/i18n';

const PIE_COLORS = ['rgb(var(--neon-rgb))', '#E63946', '#60A5FA', '#F59E0B'];

function SectionBars({ title, icon: Icon, color, total, rows }) {
  return (
    <div className="rounded-2xl p-3.5 border border-border/25" style={{ background: '#0b0b0b' }}>
      <div className="flex items-center gap-1.5 mb-2.5">
        <Icon size={12} style={{ color }} />
        <span className="text-[11px] font-black text-foreground">{title}</span>
        <span className="text-[9px] text-muted-foreground/60 mr-auto">{total}</span>
      </div>
      <div className="space-y-2">
        {rows.map(r => {
          const val = Math.max(0, r.val);
          return (
            <div key={r.label}>
              <div className="flex justify-between text-[9.5px] text-muted-foreground mb-0.5">
                <span>{r.label}</span><span className="tabular-nums">{val}</span>
              </div>
              <div className="h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.07)' }}>
                <div className="h-full rounded-full" style={{ width: total ? `${(val / total) * 100}%` : '0%', background: r.color }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * توزيع المكتبة: الحالات في رسم دائري + الأنمي والمانجا + أعلى التصنيفات.
 */
export default function ProfileBreakdown({ pieData, anime, manga, topGenres }) {
  const { t } = useLang();
  const maxGenre = topGenres[0]?.value || 1;

  return (
    <>
      {pieData.length > 0 && (
        <div className="rounded-2xl p-4 border border-border/25" style={{ background: '#0b0b0b' }}>
          <p className="text-[11px] font-bold text-muted-foreground mb-3">{t('profile.breakdown.title')}</p>
          <div className="flex items-center gap-4">
            <div className="w-24 h-24 flex-shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={24} outerRadius={46} paddingAngle={3} dataKey="value" stroke="none">
                    {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-1.5">
              {pieData.map((d, i) => (
                <div key={d.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span className="text-[10.5px] text-muted-foreground truncate">{d.name}</span>
                  </div>
                  <span className="text-[10.5px] font-bold text-foreground tabular-nums">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <SectionBars
          title={t('profile.breakdown.anime')} icon={Tv} color="rgb(var(--neon-rgb))" total={anime.total}
          rows={[
            { label: t('profile.breakdown.watching'), val: anime.watching, color: '#39FF14' },
            { label: t('profile.breakdown.completed'), val: anime.completed, color: 'rgb(var(--neon-rgb))' },
            { label: t('profile.breakdown.plan'), val: anime.plan, color: '#3B82F6' },
          ]}
        />
        <SectionBars
          title={t('profile.breakdown.manga')} icon={BookOpen} color="#60A5FA" total={manga.total}
          rows={[
            { label: t('profile.breakdown.reading'), val: manga.watching, color: '#39FF14' },
            { label: t('profile.breakdown.completed'), val: manga.completed, color: '#DC143C' },
            { label: t('profile.breakdown.plan'), val: manga.plan, color: '#3B82F6' },
          ]}
        />
      </div>

      {topGenres.length > 0 && (
        <div className="rounded-2xl p-4 border border-border/25" style={{ background: '#0b0b0b' }}>
          <div className="flex items-center gap-1.5 mb-3">
            <TrendingUp size={12} style={{ color: 'rgb(var(--neon-rgb))' }} />
            <span className="text-[11px] font-black text-foreground">{t('profile.breakdown.topGenres')}</span>
          </div>
          <div className="space-y-2">
            {topGenres.map((g, i) => (
              <div key={g.name} className="flex items-center gap-2">
                <span className="text-[9.5px] text-muted-foreground/60 w-3 tabular-nums">{i + 1}</span>
                <span className="text-[10.5px] text-foreground flex-1 truncate">{g.name}</span>
                <div className="w-16 h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.07)' }}>
                  <div className="h-full rounded-full" style={{ width: `${(g.value / maxGenre) * 100}%`, background: 'rgb(var(--neon-rgb))' }} />
                </div>
                <span className="text-[9.5px] font-bold w-4 text-left tabular-nums" style={{ color: 'rgb(var(--neon-rgb))' }}>{g.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}