import { enterToSend } from '@/lib/enterToSend';
import { sheetTransition } from '@/lib/motion';
import { useState, useCallback } from 'react';
import { Users, Plus, X, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getSection, addItem, deleteItem } from '../lib/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import EmptyState from '../components/EmptyState';
import FloatingFAB from '../components/FloatingFAB';
import { useBackClose } from '@/hooks/useBackClose';

export default function Characters() {
  const [items, setItems] = useState(() => getSection('characters'));
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  useBackClose(modalOpen, () => setModalOpen(false));
  const [form, setForm] = useState({ name: '', anime: '', imageUrl: '', notes: '' });

  const refresh = useCallback(() => setItems(getSection('characters')), []);

  const filtered = items.filter(item =>
    !search || item.name?.toLowerCase().includes(search.toLowerCase()) || item.anime?.includes(search)
  );

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    addItem('characters', { title: form.name, ...form });
    setForm({ name: '', anime: '', imageUrl: '', notes: '' });
    setModalOpen(false);
    refresh();
  };

  return (
    <div className="p-4 lg:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-foreground">الشخصيات</h2>
        {items.length > 0 && <span className="text-xs text-muted-foreground">{items.length} شخصية</span>}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Users} title="لا توجد شخصيات بعد" subtitle="أضف شخصياتك المفضلة هنا" />
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 lg:gap-3">
          {filtered.map((char, i) => (
            <div
              key={char.id}
              className={`group relative rounded-xl overflow-hidden bg-card border border-border/50 hover:border-primary/30 transition-all hover:-translate-y-1 ${i < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
              style={i < 12 ? { animationDelay: `${Math.min(i * 0.03, 0.3)}s` } : undefined}
            >
              <div className="aspect-[3/4] relative overflow-hidden">
                {char.imageUrl ? (
                  <img decoding="async" src={char.imageUrl} alt={char.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                ) : (
                  <div className="w-full h-full bg-gradient-to-b from-primary/10 to-charcoal flex items-center justify-center">
                    <span className="text-3xl font-bold text-muted-foreground/20">{char.name?.charAt(0)}</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                <button onClick={() => { deleteItem('characters', char.id); refresh(); }} className="absolute top-1 right-1 w-7 h-7 bg-black/75 border border-white/10 rounded-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Trash2 size={12} className="text-crimson" />
                </button>
                <div className="absolute bottom-0 left-0 right-0 p-2">
                  <h3 className="text-xs font-bold text-white">{char.name}</h3>
                  {char.anime && <p className="text-[9px] text-white/60">{char.anime}</p>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <FloatingFAB onClick={() => setModalOpen(true)} />

      <AnimatePresence>
        {modalOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setModalOpen(false)} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
            <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={sheetTransition} className="relative w-full sm:max-w-md glass-heavy rounded-t-3xl sm:rounded-2xl p-6">
              <div className="sm:hidden w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-4" />
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold">إضافة شخصية</h2>
                <button onClick={() => setModalOpen(false)} className="w-10 h-10 rounded-full hover:bg-muted/50 flex items-center justify-center"><X size={20} className="text-muted-foreground" /></button>
              </div>
              <form onSubmit={handleSave} className="space-y-4">
                <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="اسم الشخصية *" className="bg-muted/30 border-border/50 h-12" required />
                <Input value={form.anime} onChange={e => setForm({ ...form, anime: e.target.value })} placeholder="من أي أنمي/مانجا؟" className="bg-muted/30 border-border/50 h-12" />
                <Input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} placeholder="رابط الصورة" className="bg-muted/30 border-border/50 h-12" dir="ltr" />
                <Textarea onKeyDown={enterToSend()} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="ملاحظات..." className="bg-muted/30 border-border/50 min-h-[60px] resize-none" />
                <Button type="submit" className="w-full h-12 bg-primary text-primary-foreground font-bold hover:bg-primary/90 rounded-xl"><Plus size={18} className="ml-2" />إضافة</Button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}