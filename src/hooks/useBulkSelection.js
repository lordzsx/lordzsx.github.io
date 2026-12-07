import { useState, useRef, useCallback } from 'react';
import {
  getSection, addItem, updateItem, deleteItem,
  toggleFavorite, setNotifEnabled, getFavorites,
} from '@/lib/storage';

const WATCH_LBL = { anime: 'يشاهد حالياً', manga: 'يقرأ حالياً' };
const PLAN_LBL  = { anime: 'مشاهدة لاحقاً', manga: 'قراءة لاحقاً' };

function keyOf(item, section) {
  const id = item?.mal_id ?? item?.malId;
  return id == null ? null : `${section}:${id}`;
}
function titleOf(item) { return item?.title_english || item?.title || item?.name || ''; }
function imageOf(item) {
  return item?.imageUrl || item?.images?.jpg?.large_image_url || item?.images?.jpg?.image_url || item?.coverImage?.large || null;
}
function genreOf(item) {
  if (Array.isArray(item?.genres)) return item.genres.map(g => g.name || g).filter(Boolean).join(', ');
  return item?.genre || '';
}
// Anime labels map to their manga equivalents when the selected work is manga.
function mapStatus(status, section) {
  if (section === 'manga') {
    if (status === WATCH_LBL.anime) return WATCH_LBL.manga;
    if (status === PLAN_LBL.anime) return PLAN_LBL.manga;
  }
  return status;
}

/**
 * useBulkSelection — long-press multi-select for cards that are NOT library
 * rows (e.g. Home). Works already in the library are updated in place; works
 * that aren't get added on the first action that needs them.
 */
export function useBulkSelection() {
  const [mode, setMode] = useState(false);
  const [keys, setKeys] = useState([]);
  const picked = useRef(new Map()); // key -> { section, malId, item }

  const start = useCallback((item, section) => {
    const k = keyOf(item, section); if (!k) return;
    picked.current.set(k, { section, malId: String(item.mal_id ?? item.malId), item });
    setMode(true); setKeys([k]);
  }, []);

  const toggle = useCallback((item, section) => {
    const k = keyOf(item, section); if (!k) return;
    picked.current.set(k, { section, malId: String(item.mal_id ?? item.malId), item });
    setKeys(prev => (prev.includes(k) ? prev.filter(x => x !== k) : [...prev, k]));
  }, []);

  const clear = useCallback(() => { setMode(false); setKeys([]); picked.current.clear(); }, []);

  const isSelected = (item, section) => {
    const k = keyOf(item, section);
    return !!k && keys.includes(k);
  };

  const withEach = (fn) => {
    keys.forEach(k => { const e = picked.current.get(k); if (e) fn(e); });
    clear();
  };

  // Ensure the work exists in the library, returning its record.
  const ensure = (e) => {
    const list = getSection(e.section);
    const found = list.find(i => String(i.malId) === e.malId);
    if (found) return found;
    addItem(e.section, {
      title: titleOf(e.item),
      type: e.item?.type || (e.section === 'manga' ? 'مانجا' : 'تلفاز'),
      score: e.item?.score || null,
      imageUrl: imageOf(e.item),
      genre: genreOf(e.item),
      status: WATCH_LBL[e.section],
      notes: '',
      malId: e.malId,
      releaseDate: e.item?.aired?.from || e.item?.published?.from || null,
    });
    return getSection(e.section).find(i => String(i.malId) === e.malId);
  };

  const applyStatus = (status) => withEach(e => {
    const target = ensure(e);
    if (target) updateItem(e.section, target.id, { status: mapStatus(status, e.section) });
  });

  const favorite = () => withEach(e => {
    ensure(e);
    const favId = `mal_${e.malId}`;
    if (!getFavorites().some(f => f.originalId === favId && f.type === e.section)) {
      toggleFavorite({ id: favId, title: titleOf(e.item), imageUrl: imageOf(e.item), score: e.item?.score || null }, e.section);
    }
  });

  const notif = () => withEach(e => setNotifEnabled(`mal_${e.malId}`, e.section, true));

  const remove = () => withEach(e => {
    const found = getSection(e.section).find(i => String(i.malId) === e.malId);
    if (found) deleteItem(e.section, found.id);
  });

  return { mode, keys, count: keys.length, start, toggle, clear, isSelected, applyStatus, favorite, notif, remove };
}