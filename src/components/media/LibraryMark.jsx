import { Eye, CheckCircle2, Clock3, Pause, XCircle, Bookmark } from 'lucide-react';

const ICONS = { eye: Eye, check: CheckCircle2, clock: Clock3, pause: Pause, x: XCircle, bookmark: Bookmark };

/**
 * The small colour-coded mark shown on a work card when the work is already
 * in the library. The colour is the list; the short label spells it out.
 */
export default function LibraryMark({ entry, className = '', iconOnly = false }) {
  if (!entry) return null;
  const Icon = ICONS[entry.icon] || Bookmark;
  return (
    <span
      title={entry.status ? `في مكتبتك: ${entry.status}` : 'في مكتبتك'}
      dir="rtl"
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-black leading-none text-white shadow-sm ${className}`}
      style={{ background: entry.color, boxShadow: `0 0 8px ${entry.color}55` }}
    >
      <Icon size={9} strokeWidth={3} />
      {!iconOnly && <span>{entry.short}</span>}
    </span>
  );
}
