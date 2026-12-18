import { motion, AnimatePresence } from 'framer-motion';
import { X, Heart, Trash2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useMultiSelect } from '@/lib/multiSelect';
import { getSection, addItem, updateItem, deleteItem, toggleFavorite } from '@/lib/storage';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { isNotStarted } from '@/lib/smartStatus';
import { useLang } from '@/lib/i18n';

const ANIME = ['يشاهد حالياً', 'مكتمل', 'مشاهدة لاحقاً', 'معلّق', 'متروك'];
const MANGA = ['يقرأ حالياً', 'مكتمل', 'قراءة لاحقاً', 'معلّق', 'متروك'];
const PLAN = ['مشاهدة لاحقاً', 'قراءة لاحقاً'];

// Status value is the internal matching/storage key (never translate); this
// only maps it to a display label, same pattern as QuickActionsHost.
function statusLabel(status, t) {
  const map = {
    'يشاهد حالياً': t('library.status.watching'),
    'يقرأ حالياً': t('library.status.reading'),
    'مكتمل': t('library.status.completed'),
    'مشاهدة لاحقاً': t('library.status.planToWatch'),
    'قراءة لاحقاً': t('library.status.planToRead'),
    'معلّق': t('library.status.onHold'),
    'متروك': t('library.status.dropped'),
  };
  return map[status] || status;
}

const malOf = (it) => String(it.malId || it.mal_id || '');

function applyStatus(it, section, status) {
  const mal = malOf(it);
  if (!mal) return;
  const existing = getSection(section).find(i => String(i.malId) === mal);
  if (existing) { updateItem(section, existing.id, { status }); return; }
  if (isNotStarted(it) && !PLAN.includes(status)) return;
  addItem(section, {
    title: it.title && it.malId ? it.title : getDisplayTitle(it), type: it.type || (section === 'anime' ? 'تلفاز' : 'مانجا'),
    score: it.score ?? null, imageUrl: it.imageUrl || getBestImage(it.images), genre: it.genre || '', status, notes: '',
    episodes: it.episodes || null, chapters: it.chapters || null, volumes: it.volumes || null, malId: mal,
    airingStatus: it.airingStatus || it.status || null, title_english: it.title_english || '', title_japanese: it.title_japanese || '',
    synonyms: (it.title_synonyms || []).join(','),
  });
}

export default function MultiSelectBar() {
  const { t, dir } = useLang();
  const ms = useMultiSelect();
  const entries = ms.entries();
  const sections = new Set(entries.map(e => e.section));
  const section = sections.size === 1 ? [...sections][0] : null;
  const statuses = section === 'manga' ? MANGA : ANIME;

  const run = (fn) => { entries.forEach(({ item, section: s }) => fn(item, s)); ms.clear(); };

  return createPortal(
    <AnimatePresence>
      {ms.active && (
        <motion.div initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }}
          className="fixed left-3 right-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[110] rounded-2xl border border-primary/30 bg-[#0e0e10]/95 backdrop-blur-xl p-2.5" dir={dir}>
          <div className="flex items-center gap-2 mb-2">
            <button onClick={ms.clear} aria-label={t('multiSelectBar.cancel')} className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center"><X size={16} /></button>
            <span className="text-xs font-black text-white flex-1">{t('multiSelectBar.selectedCount', { n: ms.count })}</span>
            <button onClick={() => run((it, s) => toggleFavorite({ id: `mal_${malOf(it)}`, title: getDisplayTitle(it) || it.title, imageUrl: it.imageUrl || getBestImage(it.images), score: it.score }, s))}
              aria-label={t('multiSelectBar.favorite')} className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center"><Heart size={15} /></button>
            <button onClick={() => run((it, s) => { const e = getSection(s).find(i => String(i.malId) === malOf(it)); if (e) deleteItem(s, e.id); })}
              aria-label={t('multiSelectBar.removeFromLibrary')} className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-crimson"><Trash2 size={15} /></button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
            {(section ? statuses : ANIME.filter(x => PLAN.includes(x) || x === 'مكتمل' || x === 'معلّق' || x === 'متروك')).map(st => (
              <button key={st} onClick={() => run((it, s) => applyStatus(it, s, section ? st : (s === 'manga' ? ({ 'مشاهدة لاحقاً': 'قراءة لاحقاً' }[st] || st) : st)))}
                className="flex-shrink-0 px-3 h-8 rounded-full text-[11px] font-bold bg-white/5 border border-white/10 text-white active:scale-95">{statusLabel(st, t)}</button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>, document.body);
}
