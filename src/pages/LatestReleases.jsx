import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Play, Sparkles, Users, Tv, BookOpen } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { loadLatestState, saveLatestState } from '@/lib/latestState';
import LatestEpisodesPage from '@/components/latest/LatestEpisodesPage';
import NewWorksPage from '@/components/latest/NewWorksPage';
import FollowingPage from '@/components/latest/FollowingPage';

// Three main pages, each with its own anime / manga section.
const TABS = [
  { key: 'episodes', label: 'الحلقات والفصول', Icon: Play, accent: '#DC143C' },
  { key: 'new', label: 'أعمال جديدة', Icon: Sparkles, accent: '#39FF14' },
  { key: 'following', label: 'ما أتابعه', Icon: Users, accent: '#60A5FA' },
];

const DESCRIPTIONS = {
  episodes: {
    anime: 'أحدث الحلقات الصادرة — بطاقة واحدة لكل عمل، وأحدث حلقة تُصعَد للأولى',
    manga: 'أحدث الفصول الصادرة — بطاقة واحدة لكل عمل، وأحدث فصل يُصعَد للأولى',
  },
  new: {
    anime: 'كل الأعمال الجديدة والقادمة — الأعمال التي لم تُعرض بعد تظهر بشارة «قريباً»',
    manga: 'كل الأعمال الجديدة والقادمة — المانجا التي لم تبدأ بعد تظهر بشارة «قريباً»',
  },
  following: {
    anime: 'الأعمال التي تشاهدها الآن من مكتبتك فقط',
    manga: 'الأعمال التي تقرأها الآن من مكتبتك فقط',
  },
};

export default function LatestReleases() {
  const [saved] = useState(() => loadLatestState() || {});
  const pickTab = () => (['episodes', 'new', 'following'].includes(saved.tab) ? saved.tab : 'episodes');
  const pickType = (key) => (['anime', 'manga'].includes(saved[key]) ? saved[key] : 'anime');

  const [tab, setTab] = useState(pickTab);
  const [epsType, setEpsType] = useState(pickType('epsType'));
  const [newType, setNewType] = useState(pickType('newType'));
  const [followType, setFollowType] = useState(pickType('followType'));

  useScrollRestoration('latest');

  useEffect(() => {
    saveLatestState({ tab, epsType, newType, followType });
  }, [tab, epsType, newType, followType]);

  const type = tab === 'episodes' ? epsType : tab === 'new' ? newType : followType;
  const setType = tab === 'episodes' ? setEpsType : tab === 'new' ? setNewType : setFollowType;
  const activeTab = TABS.find((t) => t.key === tab) || TABS[0];

  const changeTab = (key) => {
    if (key === tab) return;
    setTab(key);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir="rtl">
      {/* Sticky header: the three pages + the anime/manga switch */}
      <div className="sticky top-header-safe z-30 sticky-bar">
        <div className="page-x grid grid-cols-3 gap-2 pt-3">
          {TABS.map(({ key, label, Icon, accent }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                onClick={() => changeTab(key)}
                className={`relative flex flex-col items-center gap-1 py-2 rounded-xl border transition-colors active:scale-95 ${
                  active ? 'border-transparent' : 'border-white/[0.07] text-muted-foreground'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="latest-tab"
                    transition={indicatorTransition}
                    className="absolute inset-0 rounded-xl"
                    style={{ background: `${accent}22`, border: `1px solid ${accent}88` }}
                  />
                )}
                <Icon size={13} className="relative" style={{ color: active ? accent : undefined }} />
                <span className="relative text-[11px] font-black" style={{ color: active ? accent : undefined }}>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="page-x flex items-center justify-between gap-2 py-2.5">
          <div className="flex bg-[#141414] rounded-xl p-0.5 border border-border/30">
            {[
              { key: 'anime', label: 'أنمي', Icon: Tv },
              { key: 'manga', label: 'مانجا', Icon: BookOpen },
            ].map(({ key, label, Icon }) => {
              const active = type === key;
              return (
                <button
                  key={key}
                  onClick={() => setType(key)}
                  className={`relative flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${active ? 'text-white' : 'text-muted-foreground'}`}
                >
                  {active && (
                    <motion.span
                      layoutId="latest-type"
                      transition={indicatorTransition}
                      className="absolute inset-0 rounded-lg"
                      style={{ background: activeTab.accent, boxShadow: `0 0 10px ${activeTab.accent}55` }}
                    />
                  )}
                  <Icon size={11} className="relative" /> <span className="relative">{label}</span>
                </button>
              );
            })}
          </div>

          <span className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground/70">
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: activeTab.accent }} />
            تحديث تلقائي
          </span>
        </div>

        <p className="page-x pb-2.5 text-[11px] text-muted-foreground/70 leading-snug">
          {DESCRIPTIONS[tab][type]}
        </p>
      </div>

      <div className="page-x py-4">
        {tab === 'episodes' && <LatestEpisodesPage mediaType={epsType} />}
        {tab === 'new' && <NewWorksPage mediaType={newType} />}
        {tab === 'following' && <FollowingPage mediaType={followType} />}
      </div>
    </div>
  );
}