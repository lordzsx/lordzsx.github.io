import { Eye, CheckCircle2, Clock3, Pause, XCircle, Bookmark } from 'lucide-react';
import { useLang } from '@/lib/i18n';

const ICONS = { eye: Eye, check: CheckCircle2, clock: Clock3, pause: Pause, x: XCircle, bookmark: Bookmark };

/**
 * The small colour-coded mark shown on a work card when the work is already
 * in the library. The colour is the list; the short label spells it out.
 *
 * entry.status/entry.short are the library's stored status strings (always
 * Arabic -- see libraryMarks.js/storage.js, which compare against them
 * directly), so only the wrapper tooltip text is translated here.
 */
export default function LibraryMark({ entry, className = '', iconOnly = false }) {
  const { t, dir } = useLang();
  if (!entry) return null;
  const Icon = ICONS[entry.icon] || Bookmark;
  return (
    <span
      title={entry.status ? t('library.inLibraryWithStatus', { status: entry.status }) : t('library.inLibrary')}
      dir={dir}
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-black leading-none text-white shadow-sm ${className}`}
      style={{ background: entry.color, boxShadow: `0 0 8px ${entry.color}55` }}
    >
      <Icon size={9} strokeWidth={3} />
      {!iconOnly && <span>{entry.short}</span>}
    </span>
  );
}
