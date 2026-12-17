import { useState } from 'react';
import { Star, Tv, BookOpen } from 'lucide-react';
import { motion } from 'framer-motion';
import { getSection, useLibraryVersion } from '../lib/storage';
import SearchBar from '../components/SearchBar';
import EmptyState from '../components/EmptyState';

const SCORE_LABELS = {
  10: 'تحفة فنية', 9: 'رائع', 8: 'ممتاز', 7: 'جيد جداً',
  6: 'جيد', 5: 'متوسط', 4: 'أقل من المتوسط', 3: 'ضعيف', 2: 'سيء', 1: 'كارثي',
};

const SCORE_COLORS = {
  10: 'border-neon/30 from-neon/20', 9: 'border-green-500/20 from-green-500/15',
  8: 'border-blue-400/20 from-blue-400/15', 7: 'border-cyan-400/20 from-cyan-400/15',
  6: 'border-yellow-400/20 from-yellow-400/15', 5: 'border-orange-400/20 from-orange-400/10',
  4: 'border-orange-500/20 from-orange-500/10', 3: 'border-red-400/20 from-red-400/10',
  2: 'border-red-500/20 from-red-500/10', 1: 'border-crimson/20 from-crimson/10',
};

export default function Rating() {
  const [search, setSearch] = useState('');
  // Re-render on any library change -- a score/status edited elsewhere while
  // this page stays open (e.g. a quick-actions sheet) used to need a full
  // reload before it showed up here.
  useLibraryVersion();

  const anime = getSection('anime').filter(i => i.score);
  const manga = getSection('manga').filter(i => i.score);
  const allItems = [
    ...anime.map(i => ({ ...i, itemType: 'anime' })),
    ...manga.map(i => ({ ...i, itemType: 'manga' })),
  ].sort((a, b) => b.score - a.score);

  const filtered = allItems.filter(item =>
    !search || item.title?.toLowerCase().includes(search.toLowerCase())
  );

  const grouped = {};
  for (let s = 10; s >= 1; s--) {
    const items = filtered.filter(i => Math.floor(i.score) === s);
    if (items.length > 0) grouped[s] = items;
  }

  return (
    <div className="p-4 lg:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-foreground">التقييم</h2>
        {allItems.length > 0 && <span className="text-xs text-muted-foreground">{allItems.length} عنوان</span>}
      </div>

      <SearchBar value={search} onChange={setSearch} placeholder="ابحث في التقييمات..." />

      {Object.keys(grouped).length === 0 ? (
        <EmptyState icon={Star} title="لا توجد تقييمات" subtitle="قيّم أعمالك من قسم الأنمي أو المانجا" />
      ) : (
        <div className="mt-5 space-y-4">
          {Object.entries(grouped).map(([score, items]) => (
            <motion.div
              key={score}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`rounded-xl border bg-gradient-to-l to-transparent p-4 ${SCORE_COLORS[score] || 'border-border'}`}
            >
              <div className="flex items-center gap-2 mb-3">
                <Star size={16} className="text-yellow-400" fill="currentColor" />
                <span className="text-lg font-black text-foreground">{score}</span>
                <span className="text-xs text-muted-foreground">{SCORE_LABELS[score]}</span>
                <span className="text-[10px] text-muted-foreground/50 mr-auto">({items.length})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {items.map(item => (
                  <div key={item.id} className="flex items-center gap-2 glass rounded-lg px-2 py-1.5">
                    {item.imageUrl ? (
                      <img decoding="async" src={item.imageUrl} alt="" className="w-7 h-9 rounded object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-7 h-9 rounded bg-muted/50 flex items-center justify-center flex-shrink-0">
                        {item.itemType === 'anime' ? <Tv size={10} className="text-muted-foreground" /> : <BookOpen size={10} className="text-muted-foreground" />}
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-medium text-foreground line-clamp-1 max-w-[90px]">{item.title}</p>
                      <p className="text-[9px] text-muted-foreground">{item.score}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}