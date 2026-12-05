import { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const GENRES = [
  { id: 1, name: 'اكشن' }, { id: 2, name: 'مغامرات' }, { id: 4, name: 'كوميديا' },
  { id: 6, name: 'مصاص دماء' }, { id: 7, name: 'غموض' }, { id: 8, name: 'دراما' },
  { id: 10, name: 'فانتازيا' }, { id: 11, name: 'لعبة' }, { id: 13, name: 'تاريخي' },
  { id: 14, name: 'رعب' }, { id: 16, name: 'خارق للطبيعة' }, { id: 17, name: 'فنون قتالية' },
  { id: 18, name: 'موسيقى' }, { id: 19, name: 'سامواري' }, { id: 20, name: 'أبطال خارقون' },
  { id: 21, name: 'شيطاني' }, { id: 22, name: 'رومانسي' }, { id: 23, name: 'مدرسي' },
  { id: 24, name: 'خيال علمي' }, { id: 25, name: 'نبلاء' }, { id: 27, name: 'سحر' },
  { id: 30, name: 'رياضي' }, { id: 32, name: 'فضاء' }, { id: 33, name: 'شريحة من الحياة' },
  { id: 34, name: 'بناء مملكة' }, { id: 36, name: 'شونين' }, { id: 38, name: 'عسكري' },
  { id: 40, name: 'نفسي' }, { id: 41, name: 'قراصنة' }, { id: 44, name: 'تنانين' },
  { id: 45, name: 'أشباح' }, { id: 46, name: 'جوسي' }, { id: 47, name: 'عودة بالزمن' },
  { id: 48, name: 'محاكاة ساخرة' }, { id: 50, name: 'مأساة' }, { id: 51, name: 'بطل مضاد' },
  { id: 52, name: 'عبقري' }, { id: 54, name: 'سياسة' }, { id: 56, name: 'زواج مدبر' },
  { id: 57, name: 'مثلث حب' }, { id: 62, name: 'ايسيكاي' }, { id: 63, name: 'جريمة' },
].sort((a, b) => a.name.localeCompare(b.name, 'ar'));

const SCORES = ['10', '9+', '8+', '7+', '6+'];
const YEARS = Array.from({ length: new Date().getFullYear() - 1969 }, (_, i) => String(new Date().getFullYear() - i));

export default function LibraryFilters({ filters, onChange }) {
  const [open, setOpen] = useState(false);
  const { genre, score, year } = filters;

  const activeCount = [genre, score, year].filter(Boolean).length;
  const update = (key, val) => onChange({ ...filters, [key]: filters[key] === val ? '' : val });
  const reset = () => { onChange({ genre: '', score: '', year: '' }); };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-bold border transition-all flex-shrink-0"
        style={activeCount > 0 ? {
          background: 'rgb(var(--neon-rgb) / 0.08)',
          borderColor: 'rgb(var(--neon-rgb) / 0.35)',
          color: 'rgb(var(--neon-rgb))',
          boxShadow: '0 0 10px rgb(var(--neon-rgb))'
        } : {
          background: 'rgba(255,255,255,0.05)',
          borderColor: 'rgba(255,255,255,0.15)',
          color: 'hsl(var(--muted-foreground))'
        }}
      >
        <SlidersHorizontal size={13} />
        {activeCount > 0 && (
          <span className="w-4 h-4 rounded-full text-black text-[9px] flex items-center justify-center font-black" style={{ background: 'rgb(var(--neon-rgb))' }}>{activeCount}</span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-50"
              onClick={() => setOpen(false)}
            />
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-50 rounded-t-3xl border-t border-border/40 flex flex-col"
              style={{ maxHeight: '85vh', background: 'rgba(8,8,8,0.98)', backdropFilter: 'blur(20px)' }}
              dir="rtl"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-border/20 flex-shrink-0">
                <button onClick={reset} className="text-xs text-muted-foreground hover:text-foreground">إعادة تعيين</button>
                <div className="w-10 h-1 rounded-full bg-border" />
                <button
                  onClick={() => setOpen(false)}
                  className="text-xs font-bold text-black px-4 py-1.5 rounded-xl"
                  style={{ background: 'rgb(var(--neon-rgb))', boxShadow: '0 0 10px rgb(var(--neon-rgb))' }}
                >تطبيق</button>
              </div>

              <div className="overflow-y-auto flex-1 p-5 space-y-6 pb-16">
                {/* Score */}
                <div>
                  <p className="text-sm font-bold text-foreground mb-3">التقييم</p>
                  <div className="flex flex-wrap gap-2">
                    {SCORES.map(s => (
                      <FilterChip key={s} label={`★ ${s}`} active={score === s} onClick={() => update('score', s)} />
                    ))}
                  </div>
                </div>

                {/* Year */}
                <div>
                  <p className="text-sm font-bold text-foreground mb-3">السنة</p>
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                    {YEARS.map(y => (
                      <FilterChip key={y} label={y} active={year === y} onClick={() => update('year', y)} />
                    ))}
                  </div>
                </div>

                {/* Genres */}
                <div>
                  <p className="text-sm font-bold text-foreground mb-3">التصنيف</p>
                  <div className="flex flex-wrap gap-2">
                    {GENRES.map(g => (
                      <FilterChip key={g.id} label={g.name} active={genre === g.name} onClick={() => update('genre', g.name)} />
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

function FilterChip({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-1.5 rounded-full text-xs font-medium border transition-all"
      style={active ? {
        background: 'rgb(var(--neon-rgb) / 0.12)',
        borderColor: 'rgb(var(--neon-rgb) / 0.4)',
        color: 'rgb(var(--neon-rgb))',
        boxShadow: '0 0 10px rgb(var(--neon-rgb))'
      } : {
        background: 'rgba(255,255,255,0.05)',
        borderColor: 'rgba(255,255,255,0.15)',
        color: 'hsl(var(--muted-foreground))'
      }}
    >
      {label}
    </button>
  );
}