import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Clock, Play, Tv, BookOpen, Sparkles, Trash2 } from 'lucide-react';
import { getSection } from '../lib/storage';

const MAX_LOG = 30;

function getLog() {
  try {
    return JSON.parse(localStorage.getItem('zord_activity_log') || '[]');
  } catch { return []; }
}

export function addToActivityLog(item) {
  try {
    let log = getLog();
    log = log.filter(i => i.id !== item.id);
    log.unshift({ ...item, openedAt: Date.now() });
    if (log.length > MAX_LOG) log = log.slice(0, MAX_LOG);
    localStorage.setItem('zord_activity_log', JSON.stringify(log));
  } catch {}
}

export default function ActivityLog() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('anime');
  const [log, setLog] = useState(() => getLog());

  const animeLog = log.filter(i => i.section === 'anime').slice(0, 30);
  const mangaLog = log.filter(i => i.section === 'manga').slice(0, 30);

  const displayed = tab === 'anime' ? animeLog : mangaLog;

  const pct = Math.min(100, (log.length / MAX_LOG) * 100);

  const handleOpen = (item) => {
    if (item.malId) {
      navigate(`/discover/${item.section === 'manga' ? 'manga' : 'anime'}/${item.malId}`);
    }
  };

  const deleteItem = (itemId) => {
    const updated = log.filter(i => i.id !== itemId);
    localStorage.setItem('zord_activity_log', JSON.stringify(updated));
    setLog(updated);
  };

  const clearSection = (section) => {
    const updated = log.filter(i => i.section !== section);
    localStorage.setItem('zord_activity_log', JSON.stringify(updated));
    setLog(updated);
  };

  return (
    <div className="p-4 lg:p-6 pb-28 lg:pb-10" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between mb-1">
        <div>
          <h2 className="text-lg font-black text-foreground">سجل النشاط</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{log.length}/30 عمل فريد</p>
        </div>
        <div className="text-right">
          <span className="text-xs font-bold text-crimson">{log.length}/30</span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-4 h-1.5 rounded-full bg-muted/30 overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className="h-full rounded-full bg-crimson"
          style={{ boxShadow: '0 0 8px rgba(220,20,60,0.5)' }}
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 mb-4">
        {[
          { key: 'anime', label: 'الأنمي', count: animeLog.length },
          { key: 'manga', label: 'المانجا', count: mangaLog.length },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold transition-all border ${
              tab === t.key
                ? 'bg-crimson text-white border-crimson'
                : 'bg-muted/20 text-muted-foreground border-border/30'
            }`}
          >
            {t.label}
            <span className={`text-[10px] font-black ${tab === t.key ? 'text-white/80' : 'text-muted-foreground/60'}`}>{t.count}</span>
          </button>
        ))}
        {displayed.length > 0 && (
          <button
            onClick={() => clearSection(tab)}
            className="mr-auto flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-bold text-destructive/70 border border-destructive/20 hover:bg-destructive/10 transition-all"
          >
            <Trash2 size={11} />
            مسح الكل
          </button>
        )}
      </div>

      {/* List */}
      {displayed.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <Clock size={40} className="text-muted-foreground/20" />
          <p className="text-sm text-muted-foreground">لا يوجد سجل نشاط بعد</p>
          <p className="text-xs text-muted-foreground/50">افتح أي عمل لتظهر هنا</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {displayed.map((item, i) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              onClick={() => handleOpen(item)}
              className="flex gap-3 p-3 rounded-2xl bg-card border border-border/40 hover:border-crimson/30 cursor-pointer transition-all group"
            >
              {/* Rank */}
              <div className="flex-shrink-0 w-6 flex items-center justify-center">
                <span className="text-xs font-black text-muted-foreground/40">{i + 1}</span>
              </div>

              {/* Poster */}
              <div className="w-14 h-20 flex-shrink-0 rounded-xl overflow-hidden bg-muted/20">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    {item.section === 'manga' ? <BookOpen size={18} className="text-muted-foreground/30" /> : <Tv size={18} className="text-muted-foreground/30" />}
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-foreground line-clamp-2 leading-tight mb-1">{item.title}</h3>
                {item.genre && (
                  <p className="text-[10px] text-muted-foreground line-clamp-1">{item.genre}</p>
                )}
                {item.score && (
                  <span className="text-[10px] text-yellow-400 font-bold">★ {item.score}</span>
                )}
                {item.status && (
                  <p className="text-[10px] text-neon mt-0.5">{item.status}</p>
                )}
              </div>

              {/* Actions */}
              <div className="flex-shrink-0 flex flex-col items-end justify-center gap-2">
                <button className="flex items-center gap-1 text-[10px] text-crimson font-bold group-hover:text-crimson transition-colors">
                  <Play size={10} fill="currentColor" />
                  استكمال
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteItem(item.id); }}
                  className="flex items-center gap-1 text-[10px] text-muted-foreground/50 hover:text-destructive transition-colors"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Random pick FAB */}
      {log.length > 0 && (
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={() => {
            const planItems = log.filter(i => i.status === 'خطة للمشاهدة' || i.status === 'خطة للقراءة');
            const pool = planItems.length > 0 ? planItems : log;
            const random = pool[Math.floor(Math.random() * pool.length)];
            if (random) handleOpen(random);
          }}
          className="fixed bottom-24 left-4 w-14 h-14 rounded-full flex items-center justify-center shadow-2xl z-40"
          style={{ background: 'radial-gradient(circle, #DC143C, #8B0000)', boxShadow: '0 0 20px rgba(220,20,60,0.4)' }}
        >
          <Sparkles size={22} className="text-white" />
        </motion.button>
      )}
    </div>
  );
}