import { Eye, CheckCircle2, Clock3, Pause, XCircle, Bookmark } from 'lucide-react';
import { useLibraryEntry } from '@/lib/libraryMarks';
import { useLang } from '@/lib/i18n';

export const LIBRARY_ICONS = { eye: Eye, check: CheckCircle2, clock: Clock3, pause: Pause, x: XCircle, bookmark: Bookmark };

// Stored library status (always Arabic) -> display key.
export const LIBRARY_STATUS_KEYS = {
  'يشاهد حالياً': 'library.status.watching',
  'يُشاهد حالياً': 'library.status.watching',
  'يقرأ حالياً': 'library.status.reading',
  'يُقرأ حالياً': 'library.status.reading',
  'مكتمل': 'library.status.completed',
  'مشاهدة لاحقاً': 'library.status.planned',
  'قراءة لاحقاً': 'library.status.planned',
  'خطة للمشاهدة': 'library.status.planned',
  'خطة للقراءة': 'library.status.planned',
  'معلّق': 'library.status.onHold',
  'موقوف': 'library.status.onHold',
  'متروك': 'library.status.dropped',
  'مُسقط': 'library.status.dropped',
  'قريباً': 'library.status.comingSoon',
};

/** Short list name for a card: "أشاهد" in Arabic, "Watching" in English. */
export function libraryLabel(entry, lang, t) {
  if (lang !== 'en') return entry.short;
  const key = entry.soon ? 'library.status.comingSoon' : LIBRARY_STATUS_KEYS[entry.status];
  return key ? t(key) : t('library.inLibrary');
}

/**
 * The library status of a work as a small pill, for lists and thumbnails with
 * no volume card. Draws nothing for a work that is not in the library.
 */
export default function LibraryMark({ section, workId, item = null, className = '' }) {
  const { t, lang, dir } = useLang();
  const entry = useLibraryEntry(section, workId, item);
  if (!entry) return null;
  const Icon = LIBRARY_ICONS[entry.icon] || Bookmark;
  return (
    <span dir={dir} className={`lib-mark ${className}`} style={/** @type {any} */ ({ '--tone': entry.color })}>
      <Icon size={10} strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">{t('library.inLibrary')}: </span>
      {libraryLabel(entry, lang, t)}
    </span>
  );
}
