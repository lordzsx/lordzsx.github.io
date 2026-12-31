import { Check, Minus } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/**
 * The selection corner of a card, drawn inside its Volume: the top corner on
 * the starting side (right in Arabic). A press there selects the work instead
 * of opening it, for finger and mouse. The card's own click does it, through
 * pick.press(event), so holding the corner still opens the actions sheet.
 */
export default function SelectMark({ pick }) {
  const { t } = useLang();
  if (!pick.enabled) return null;
  if (pick.selecting) {
    return (
      <span className="vol-check" data-on={pick.state !== 'none' ? '' : undefined}>
        {pick.state === 'all' ? <Check size={14} strokeWidth={3.5} /> : pick.state === 'some' ? <Minus size={14} strokeWidth={3.5} /> : null}
      </span>
    );
  }
  return (
    <span data-ms-corner role="checkbox" tabIndex={-1} aria-checked={false}
      aria-label={t('multiSelectBar.select')} title={t('multiSelectBar.select')} className="vol-pick">
      <span className="vol-check zord-mouse-only !top-7 opacity-0 transition-opacity group-hover:opacity-100" />
    </span>
  );
}
