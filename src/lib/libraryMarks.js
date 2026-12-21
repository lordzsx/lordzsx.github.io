/**
 * libraryMarks — one small, shared source for "is this work already in my
 * library, and in which list?" so every card can show the same colour-coded
 * mark. Reads the same local cache the Library page uses and re-renders on
 * `zord_data_changed`, so a work added on its detail page is marked instantly.
 */

import { useSyncExternalStore } from 'react';
import { getSection } from './storage';

export const LIBRARY_MARK_META = {
  'يشاهد حالياً':   { short: 'أشاهد',  color: '#22c55e', icon: 'eye' },
  'يقرأ حالياً':    { short: 'أقرأ',   color: '#22c55e', icon: 'eye' },
  'مكتمل':          { short: 'مكتمل',  color: '#DC143C', icon: 'check' },
  'مشاهدة لاحقاً':  { short: 'لاحقاً', color: '#3b82f6', icon: 'clock' },
  'قراءة لاحقاً':   { short: 'لاحقاً', color: '#3b82f6', icon: 'clock' },
  'معلّق':          { short: 'معلّق',  color: '#f97316', icon: 'pause' },
  'متروك':          { short: 'متروك',  color: '#6b7280', icon: 'x' },
  // legacy labels kept for older backups
  'يُشاهد حالياً':   { short: 'أشاهد',  color: '#22c55e', icon: 'eye' },
  'يُقرأ حالياً':    { short: 'أقرأ',   color: '#22c55e', icon: 'eye' },
  'خطة للمشاهدة':   { short: 'لاحقاً', color: '#3b82f6', icon: 'clock' },
  'خطة للقراءة':    { short: 'لاحقاً', color: '#3b82f6', icon: 'clock' },
  'موقوف':          { short: 'معلّق',  color: '#f97316', icon: 'pause' },
  'مُسقط':          { short: 'متروك',  color: '#6b7280', icon: 'x' },
};

const FALLBACK = { short: 'بالداخل', color: '#DC143C', icon: 'bookmark' };

export function normalizeLibraryId(id) {
  return String(id ?? '').replace(/^mal_/, '').trim();
}

export function libraryKey(section, id) {
  const clean = normalizeLibraryId(id);
  const kind = String(section || '').toLowerCase();
  const bucket = kind === 'manga' || kind === 'manhwa' || kind === 'manhua' ? 'manga' : 'anime';
  return clean ? `${bucket}:${clean}` : '';
}

function buildIndex() {
  const index = new Map();
  for (const section of ['anime', 'manga']) {
    for (const item of getSection(section)) {
      const key = libraryKey(section, item?.malId ?? item?.mal_id ?? item?.id);
      if (!key || index.has(key)) continue;
      const meta = LIBRARY_MARK_META[item?.status] || FALLBACK;
      index.set(key, { ...meta, status: item?.status || '', section });
    }
  }
  return index;
}

let snapshot = buildIndex();
const listeners = new Set();

function refresh() {
  snapshot = buildIndex();
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('zord_data_changed', refresh);
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key.includes('myzord_data') || event.key.includes('zord_status_pending')) refresh();
  });
}

function subscribeLibrary(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const getLibrarySnapshot = () => snapshot;

export function useLibraryIndex() {
  // One shared snapshot for every card. Rebuilding the index per card made a
  // library change cost O(cards × library size); this keeps it O(library size).
  return useSyncExternalStore(subscribeLibrary, getLibrarySnapshot, getLibrarySnapshot);
}

export function getLibraryEntry(section, id) {
  return snapshot.get(libraryKey(section, id)) || null;
}
