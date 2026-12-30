import { useState } from 'react';
import { motion } from 'framer-motion';
import { Trophy, Lock } from 'lucide-react';
import { RANKS } from '@/lib/ranks';
import { useLang } from '@/lib/i18n';

/**
 * بطاقة الرتبة: التقدم الحالي + متطلبات الرتبة التالية + معرض كل الرتب.
 */
export default function RankProgress({ rank, rankIdx, levelLabel, pct, nextRank, xpInRank, xpForNext, totalXP, completedWorks }) {
  const { t } = useLang();
  const [showGallery, setShowGallery] = useState(false);

  return (
    <>
      <div className="rounded-2xl border bg-card p-4" style={{ borderColor: `${rank.color}35` }}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm font-black" style={{ color: rank.color }}>
              {t(`rank.${rank.id}`)} {levelLabel && `· ${t('rankProgress.level')} ${levelLabel}`}
            </p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{totalXP.toLocaleString('en-US')} XP</p>
          </div>
          <button
            onClick={() => setShowGallery(s => !s)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-bold active:scale-95 transition-transform"
            style={{ borderColor: `${rank.color}40`, color: rank.color, background: `${rank.color}12` }}
          >
            <Trophy size={11} /> {showGallery ? t('rankProgress.hideRanks') : t('rankProgress.rankGallery')}
          </button>
        </div>

        {rank.noLevels ? (
          <p className="text-xs text-center font-bold mt-1" style={{ color: rank.color }}>{t('rankProgress.topRankEternal')}</p>
        ) : (
          <>
            <div className="h-2 rounded-full overflow-hidden mb-2" style={{ background: 'rgba(255,255,255,0.07)' }}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.9, ease: 'easeOut' }}
                className="h-full rounded-full"
                style={{ background: rank.color, boxShadow: `0 0 8px ${rank.glow}` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>{xpInRank.toLocaleString('en-US')} / {xpForNext.toLocaleString('en-US')} XP</span>
              <span>{t('rankProgress.next')}: {nextRank ? t(`rank.${nextRank.id}`) : ''}</span>
            </div>

            {nextRank && (
              <div className="mt-3 pt-3 border-t border-border/20 grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[9.5px] mb-1">
                    <span className="text-muted-foreground">{t('rankProgress.xpPoints')}</span>
                    <span style={{ color: rank.color }}>{Math.min(totalXP, nextRank.xpRequired).toLocaleString('en-US')}</span>
                  </div>
                  <div className="h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.07)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (totalXP / nextRank.xpRequired) * 100)}%`, background: rank.color }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[9.5px] mb-1">
                    <span className="text-muted-foreground">{t('rankProgress.completedWorks')}</span>
                    <span style={{ color: rank.color }}>{Math.min(completedWorks, nextRank.completedRequired)} / {nextRank.completedRequired}</span>
                  </div>
                  <div className="h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.07)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (completedWorks / nextRank.completedRequired) * 100)}%`, background: rank.color }} />
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {showGallery && (
        <div className="rounded-2xl p-4 border border-border bg-card">
          <p className="text-[11px] font-bold text-muted-foreground mb-2">{t('rankProgress.rankPath')}</p>
          <div className="max-h-64 overflow-y-auto space-y-1.5 pl-0.5">
            {RANKS.map((r, i) => {
              const unlocked = i <= rankIdx;
              const current = i === rankIdx;
              return (
                <div
                  key={r.id}
                  className="flex items-center gap-3 px-2.5 py-2 rounded-xl"
                  style={current ? { border: `1px solid ${r.color}60`, background: `${r.color}10` } : {}}
                >
                  <div className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{ background: unlocked ? `${r.color}25` : 'rgba(255,255,255,0.05)' }}>
                    {unlocked
                      ? <span className="text-[9px] font-black" style={{ color: r.color }}>★</span>
                      : <Lock size={9} className="text-white/20" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-black truncate" style={{ color: unlocked ? r.color : 'hsl(var(--muted-foreground))' }}>
                      {t(`rank.${r.id}`)} {current && levelLabel && `· ${levelLabel}`}
                    </p>
                    <p className="text-[8.5px] text-muted-foreground">
                      {r.noLevels ? t('rankProgress.noInternalLevels') : 'I · II · III · IV · V'} — {r.xpRequired.toLocaleString('en-US')} XP
                    </p>
                  </div>
                  {current && (
                    <span className="text-[8.5px] font-black px-1.5 py-0.5 rounded-full flex-shrink-0"
                      style={{ background: `${r.color}30`, color: r.color }}>{t('rankProgress.current')}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}