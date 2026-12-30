import { enterToSend } from '@/lib/enterToSend';
import { sheetTransition } from '@/lib/motion';
import { useState, useCallback } from 'react';
import { Gamepad2, Plus, X, Trash2, Gem, Waves } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getSection, addItem, updateItem, deleteItem } from '../lib/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import EmptyState from '../components/EmptyState';
import FloatingFAB from '../components/FloatingFAB';
import { useBackClose } from '@/hooks/useBackClose';

export default function GameProgress() {
  const [items, setItems] = useState(() => getSection('gameProgress'));
  const [modalOpen, setModalOpen] = useState(false);
  useBackClose(modalOpen, () => setModalOpen(false));
  const [form, setForm] = useState({ gameName: '', gems: '', wave: '', milestone: '', notes: '' });

  const refresh = useCallback(() => setItems(getSection('gameProgress')), []);

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.gameName.trim()) return;
    addItem('gameProgress', { title: form.gameName, ...form, gems: form.gems ? parseInt(form.gems) : 0, wave: form.wave ? parseInt(form.wave) : 0 });
    setForm({ gameName: '', gems: '', wave: '', milestone: '', notes: '' });
    setModalOpen(false);
    refresh();
  };

  const inc = (id, field, amount) => {
    const item = items.find(i => i.id === id);
    if (!item) return;
    updateItem('gameProgress', id, { [field]: (item[field] || 0) + amount });
    refresh();
  };

  return (
    <div className="p-4 lg:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-foreground">وضع اللانهاية</h2>
        {items.length > 0 && <span className="text-xs text-muted-foreground">{items.length} ألعاب</span>}
      </div>

      {items.length === 0 ? (
        <EmptyState icon={Gamepad2} title="لا توجد ألعاب بعد" subtitle="أضف لعبتك الأولى وتتبع تقدمك" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((game, i) => (
            <motion.div key={game.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl bg-card border border-border/50 hover:border-deep-sea/50 transition-all p-5">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-lg bg-deep-sea/20 flex items-center justify-center">
                    <Gamepad2 size={16} className="text-blue-400" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm">{game.gameName || game.title}</h3>
                    {game.milestone && <p className="text-[10px] text-neon">{game.milestone}</p>}
                  </div>
                </div>
                <button onClick={() => { deleteItem('gameProgress', game.id); refresh(); }} className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-muted/50">
                  <Trash2 size={14} className="text-muted-foreground" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-muted/20 p-3 text-center">
                  <Gem size={14} className="text-purple-400 mx-auto mb-1" />
                  <p className="text-lg font-bold">{game.gems || 0}</p>
                  <p className="text-[10px] text-muted-foreground mb-2">جواهر</p>
                  <div className="flex gap-1 justify-center">
                    {[1, 10, 100].map(n => <button key={n} onClick={() => inc(game.id, 'gems', n)} className="text-[10px] bg-muted/50 rounded px-1.5 py-1">+{n}</button>)}
                  </div>
                </div>
                <div className="rounded-lg bg-muted/20 p-3 text-center">
                  <Waves size={14} className="text-blue-400 mx-auto mb-1" />
                  <p className="text-lg font-bold">{game.wave || 0}</p>
                  <p className="text-[10px] text-muted-foreground mb-2">موجة</p>
                  <div className="flex gap-1 justify-center">
                    {[1, 5, 10].map(n => <button key={n} onClick={() => inc(game.id, 'wave', n)} className="text-[10px] bg-muted/50 rounded px-1.5 py-1">+{n}</button>)}
                  </div>
                </div>
              </div>
              {game.notes && <p className="text-xs text-muted-foreground mt-3">{game.notes}</p>}
            </motion.div>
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
                <h2 className="text-lg font-bold">إضافة لعبة</h2>
                <button onClick={() => setModalOpen(false)} className="w-10 h-10 rounded-full hover:bg-muted/50 flex items-center justify-center"><X size={20} className="text-muted-foreground" /></button>
              </div>
              <form onSubmit={handleSave} className="space-y-4">
                <Input value={form.gameName} onChange={e => setForm({ ...form, gameName: e.target.value })} placeholder="اسم اللعبة *" className="bg-muted/30 border-border/50 h-12" required />
                <div className="grid grid-cols-2 gap-3">
                  <Input type="number" value={form.gems} onChange={e => setForm({ ...form, gems: e.target.value })} placeholder="الجواهر" className="bg-muted/30 border-border/50 h-12" />
                  <Input type="number" value={form.wave} onChange={e => setForm({ ...form, wave: e.target.value })} placeholder="الموجة" className="bg-muted/30 border-border/50 h-12" />
                </div>
                <Input value={form.milestone} onChange={e => setForm({ ...form, milestone: e.target.value })} placeholder="الإنجاز الحالي" className="bg-muted/30 border-border/50 h-12" />
                <Textarea onKeyDown={enterToSend()} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="ملاحظات..." className="bg-muted/30 border-border/50 min-h-[60px] resize-none" />
                <Button type="submit" className="w-full h-12 bg-deep-sea text-white font-bold hover:bg-deep-sea/90 rounded-xl"><Plus size={18} className="ml-2" />إضافة</Button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}