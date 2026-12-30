import { enterToSend } from '@/lib/enterToSend';
import { sheetTransition } from '@/lib/motion';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBackClose } from '@/hooks/useBackClose';

const GENRES = ['أكشن', 'مغامرة', 'كوميدي', 'دراما', 'خيال', 'رعب', 'غموض', 'رومانسي', 'خيال علمي', 'شريحة من الحياة', 'رياضة', 'خارق للطبيعة', 'إثارة', 'إيسيكاي', 'ميكا', 'موسيقى', 'نفسي'];

const ANIME_STATUSES = ['يُشاهد حالياً', 'مكتمل', 'خطة للمشاهدة'];
const MANGA_STATUSES = ['يُقرأ حالياً', 'مكتمل', 'خطة للقراءة'];

export default function AddItemModal({ open, onClose, onSave, type = 'anime', editItem = null }) {
  useBackClose(open, onClose);
  const [form, setForm] = useState({
    title: '',
    type: type === 'anime' ? 'تلفاز' : 'مانجا',
    score: '',
    imageUrl: '',
    genre: '',
    status: '',
    notes: '',
    episodes: '',
    chapters: '',
    volumes: '',
    currentArc: '',
  });

  useEffect(() => {
    if (editItem) {
      setForm({ ...form, ...editItem, score: editItem.score?.toString() || '' });
    } else {
      setForm({
        title: '', type: type === 'anime' ? 'تلفاز' : 'مانجا', score: '', imageUrl: '',
        genre: '', status: '', notes: '', episodes: '', chapters: '', volumes: '', currentArc: '',
      });
    }
  }, [editItem, open]);

  const statuses = type === 'anime' ? ANIME_STATUSES : MANGA_STATUSES;
  const animeTypes = ['تلفاز', 'فيلم', 'أوفا', 'أونا', 'خاص'];
  const mangaTypes = ['مانجا', 'مانهوا', 'مانها', 'ون شوت'];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    onSave({
      ...form,
      score: form.score ? parseFloat(form.score) : null,
      episodes: form.episodes ? parseInt(form.episodes) : null,
      chapters: form.chapters ? parseInt(form.chapters) : null,
      volumes: form.volumes ? parseInt(form.volumes) : null,
    });
    onClose();
  };

  const toggleGenre = (g) => {
    const current = form.genre ? form.genre.split(',').map(s => s.trim()).filter(Boolean) : [];
    const updated = current.includes(g) ? current.filter(x => x !== g) : [...current, g];
    setForm({ ...form, genre: updated.join(', ') });
  };

  const selectedGenres = form.genre ? form.genre.split(',').map(s => s.trim()).filter(Boolean) : [];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={sheetTransition}
            className="relative w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto glass-heavy rounded-t-3xl sm:rounded-2xl p-6"
          >
            {/* Handle bar (mobile) */}
            <div className="sm:hidden w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-4" />

            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-foreground">
                {editItem ? 'تعديل' : 'إضافة'} {type === 'anime' ? 'أنمي' : type === 'manga' ? 'مانجا' : 'شخصية'}
              </h2>
              <button onClick={onClose} className="w-10 h-10 rounded-full hover:bg-muted/50 flex items-center justify-center min-w-[48px] min-h-[48px]">
                <X size={20} className="text-muted-foreground" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Title */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">العنوان *</label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="اسم العمل..."
                  className="bg-muted/30 border-border/50 h-12 text-sm"
                  required
                />
              </div>

              {/* Type + Status */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">النوع</label>
                  <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                    <SelectTrigger className="bg-muted/30 border-border/50 h-12 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="glass-heavy border-border/50">
                      {(type === 'anime' ? animeTypes : mangaTypes).map(t => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">الحالة</label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                    <SelectTrigger className="bg-muted/30 border-border/50 h-12 text-sm">
                      <SelectValue placeholder="اختر..." />
                    </SelectTrigger>
                    <SelectContent className="glass-heavy border-border/50">
                      {statuses.map(s => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Score + Episodes/Chapters */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">التقييم (1-10)</label>
                  <Input
                    type="number"
                    min="1"
                    max="10"
                    step="0.5"
                    value={form.score}
                    onChange={(e) => setForm({ ...form, score: e.target.value })}
                    placeholder="0"
                    className="bg-muted/30 border-border/50 h-12 text-sm"
                  />
                </div>
                {type === 'anime' ? (
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">الحلقات</label>
                    <Input
                      type="number"
                      value={form.episodes}
                      onChange={(e) => setForm({ ...form, episodes: e.target.value })}
                      placeholder="0"
                      className="bg-muted/30 border-border/50 h-12 text-sm"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">الفصول</label>
                    <Input
                      type="number"
                      value={form.chapters}
                      onChange={(e) => setForm({ ...form, chapters: e.target.value })}
                      placeholder="0"
                      className="bg-muted/30 border-border/50 h-12 text-sm"
                    />
                  </div>
                )}
              </div>

              {type === 'manga' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">المجلدات</label>
                    <Input
                      type="number"
                      value={form.volumes}
                      onChange={(e) => setForm({ ...form, volumes: e.target.value })}
                      placeholder="0"
                      className="bg-muted/30 border-border/50 h-12 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">القوس الحالي</label>
                    <Input
                      value={form.currentArc}
                      onChange={(e) => setForm({ ...form, currentArc: e.target.value })}
                      placeholder="اسم القوس..."
                      className="bg-muted/30 border-border/50 h-12 text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Image URL */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">رابط الصورة</label>
                <Input
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://..."
                  className="bg-muted/30 border-border/50 h-12 text-sm"
                  dir="ltr"
                />
              </div>

              {/* Genres */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">التصنيفات</label>
                <div className="flex flex-wrap gap-2">
                  {GENRES.map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleGenre(g)}
                      className={`text-xs px-3 py-1.5 rounded-full transition-all min-h-[32px] ${
                        selectedGenres.includes(g)
                          ? 'bg-neon/20 text-neon border border-neon/30'
                          : 'bg-muted/30 text-muted-foreground border border-transparent hover:border-border'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">ملاحظات</label>
                <Textarea
                  onKeyDown={enterToSend()}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="أضف ملاحظاتك هنا..."
                  className="bg-muted/30 border-border/50 text-sm min-h-[80px] resize-none"
                />
              </div>

              {/* Submit */}
              <Button
                type="submit"
                className="w-full h-12 bg-neon text-primary-foreground font-bold text-sm hover:bg-neon/90 rounded-xl"
              >
                <Plus size={18} className="ml-2" />
                {editItem ? 'حفظ التعديلات' : 'إضافة'}
              </Button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}