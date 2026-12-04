/**
 * ranks.js — نظام الرتب و XP
 * منطق واحد مشترك بين صفحة الملف الشخصي ولوحة الإحصائيات.
 */

export const RANKS = [
  { id: 'bronze',      label: 'Bronze',      color: '#CD7F32', glow: '#CD7F3260', xpRequired: 0,    completedRequired: 0   },
  { id: 'silver',      label: 'Silver',      color: '#C0C0C0', glow: '#C0C0C060', xpRequired: 500,  completedRequired: 5   },
  { id: 'gold',        label: 'Gold',        color: '#FFD700', glow: '#FFD70060', xpRequired: 1500, completedRequired: 15  },
  { id: 'platinum',    label: 'Platinum',    color: '#E5E4E2', glow: '#E5E4E260', xpRequired: 3000, completedRequired: 30  },
  { id: 'emerald',     label: 'Emerald',     color: '#50C878', glow: '#50C87860', xpRequired: 6000, completedRequired: 60  },
  { id: 'diamond',     label: 'Diamond',     color: '#B9F2FF', glow: '#B9F2FF60', xpRequired: 10000,completedRequired: 100 },
  { id: 'master',      label: 'Master',      color: '#A855F7', glow: '#A855F760', xpRequired: 16000,completedRequired: 150 },
  { id: 'grandmaster', label: 'Grandmaster', color: '#EF4444', glow: '#EF444460', xpRequired: 24000,completedRequired: 200 },
  { id: 'elite',       label: 'Elite',       color: '#F97316', glow: '#F9731660', xpRequired: 35000,completedRequired: 280 },
  { id: 'champion',    label: 'Champion',    color: '#06B6D4', glow: '#06B6D460', xpRequired: 50000,completedRequired: 380 },
  { id: 'legend',      label: 'Legend',      color: '#FBBF24', glow: '#FBBF2460', xpRequired: 70000,completedRequired: 500 },
  { id: 'mythic',      label: 'Mythic',      color: '#8B5CF6', glow: '#8B5CF660', xpRequired: 95000,completedRequired: 650 },
  { id: 'ascendant',   label: 'Ascendant',   color: '#10B981', glow: '#10B98160', xpRequired: 125000,completedRequired:850 },
  { id: 'zenith',      label: 'Zenith',      color: '#F43F5E', glow: '#F43F5E60', xpRequired: 160000,completedRequired:1100},
  { id: 'eternal',     label: 'Eternal',     color: '#FFFFFF', glow: '#FFFFFF40', xpRequired: 200000,completedRequired:1500, noLevels: true },
];

export const LEVELS = ['I', 'II', 'III', 'IV', 'V'];

const XP_PER_EPISODE = 5;
const XP_PER_CHAPTER = 3;
const XP_PER_COMPLETED = 50;

export function calcXP(anime = [], manga = []) {
  let xp = 0;
  anime.forEach(a => {
    if (a.status === 'مكتمل') xp += XP_PER_COMPLETED + (a.episodes || 12) * XP_PER_EPISODE;
    else xp += (a.episodes || 0) * XP_PER_EPISODE;
  });
  manga.forEach(m => {
    if (m.status === 'مكتمل') xp += XP_PER_COMPLETED + (m.chapters || 10) * XP_PER_CHAPTER;
    else xp += (m.chapters || 0) * XP_PER_CHAPTER;
  });
  return xp;
}

export function getRankInfo(xp) {
  let rankIdx = 0;
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (xp >= RANKS[i].xpRequired) { rankIdx = i; break; }
  }
  const rank = RANKS[rankIdx];
  const nextRank = RANKS[rankIdx + 1];
  if (rank.noLevels) {
    return { rank, rankIdx, level: null, levelLabel: null, pct: 100, nextRank: null, xpInRank: 0, xpForNext: 0 };
  }
  const xpInRank = xp - rank.xpRequired;
  const xpRankTotal = nextRank ? nextRank.xpRequired - rank.xpRequired : 1;
  const levelSize = xpRankTotal / 5;
  const levelIdx = Math.min(4, Math.floor(xpInRank / levelSize));
  const levelXp = xpInRank - levelIdx * levelSize;
  const pct = Math.min(100, (levelXp / levelSize) * 100);
  return {
    rank, rankIdx, level: levelIdx, levelLabel: LEVELS[levelIdx], pct, nextRank,
    xpInRank: Math.floor(levelXp), xpForNext: Math.floor(levelSize),
  };
}