import { motion, AnimatePresence } from 'framer-motion';

/**
 * Advanced filter bottom-sheet for the Library page.
 * Hosts: sort options, content-type multi-filter, genre multi-filter.
 */
export default function LibraryAdvancedFilter({
  open, onClose, onReset,
  sortOptions, sort, setSort,
  types, typeFilter, toggleType,
  genres, genreFilter, toggleGenre,
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={0.2}
            onDragEnd={(_, info) => { if (info.offset.y > 100) onClose(); }}
            className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border/40 rounded-t-3xl max-h-[85vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/20 flex-shrink-0">
              <button onClick={onReset} className="text-xs text-muted-foreground hover:text-foreground transition-colors">إعادة تعيين</button>
              <div className="w-10 h-1 rounded-full bg-border" />
              <button onClick={onClose} className="text-xs font-bold text-black bg-neon px-4 py-1.5 rounded-xl">تم</button>
            </div>

            <div className="overflow-y-auto p-5 space-y-6 pb-16" dir="rtl">
              {/* Sort */}
              <div>
                <p className="text-sm font-bold text-foreground mb-3">الترتيب</p>
                <div className="flex flex-wrap gap-2">
                  {sortOptions.map(s => (
                    <button
                      key={s.key}
                      onClick={() => setSort(s.key)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                        sort === s.key
                          ? 'bg-neon/15 text-neon border-neon/30'
                          : 'bg-muted/20 text-muted-foreground border-border/30'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Type */}
              {types.length > 0 && (
                <div>
                  <p className="text-sm font-bold text-foreground mb-3">نوع المحتوى</p>
                  <div className="flex flex-wrap gap-2">
                    {types.map(t => (
                      <button
                        key={t}
                        onClick={() => toggleType(t)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                          typeFilter.includes(t)
                            ? 'bg-crimson/15 text-crimson border-crimson/30'
                            : 'bg-muted/20 text-muted-foreground border-border/30'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Genre */}
              {genres.length > 0 && (
                <div>
                  <p className="text-sm font-bold text-foreground mb-3">الفئة</p>
                  <div className="flex flex-wrap gap-2">
                    {genres.map(g => (
                      <button
                        key={g}
                        onClick={() => toggleGenre(g)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                          genreFilter.includes(g)
                            ? 'bg-crimson/15 text-crimson border-crimson/30'
                            : 'bg-muted/20 text-muted-foreground border-border/30'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {types.length === 0 && genres.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-6">لا توجد خيارات فلترة متاحة لمكتبتك بعد</p>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}