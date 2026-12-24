import { Eye, CheckCircle2, Clock3, Pause, XCircle, Bookmark } from 'lucide-react';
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
  const key = LIBRARY_STATUS_KEYS[entry.status];
  return key ? t(key) : t('library.inLibrary');
}

/**
 * The small colour-coded mark shown on a work card when the work is already
 * in the library. The colour is the list; the short label spells it out.
 *
 * entry.status/entry.short are the library's stored status strings (always
 * Arabic -- see libraryMarks.js/storage.js, which compare against them
 * directly), so only the wrapper tooltip text is translated here.
 */
export default function LibraryMark({ entry, className = '', iconOnly = false, flush = false }) {
  const { t, lang, dir } = useLang();
  if (!entry) return null;
  const Icon = LIBRARY_ICONS[entry.icon] || Bookmark;
  return (
    <span
      title={entry.status ? t('library.inLibraryWithStatus', { status: entry.status }) : t('library.inLibrary')}
      dir={dir}
      className={`inline-flex items-center gap-1.5 text-[9px] font-black leading-none text-white shadow-sm ${flush ? 'rounded-none rounded-be-lg px-2 py-1' : 'rounded-md px-1.5 py-0.5'} ${className}`}
      style={{ background: entry.color, boxShadow: flush ? `0 6px 18px -10px ${entry.color}` : `0 0 8px ${entry.color}55` }}
    >
      <Icon size={9} strokeWidth={3} />
      {!iconOnly && <span>{libraryLabel(entry, lang, t)}</span>}
    </span>
  );
}
