import { ChevronLeft } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/**
 * One section header for every row: a bold title, optional subtitle,
 * and the "view all" action aligned to the end of the line.
 */
export default function SectionHeader({
  title,
  subtitle,
  onViewAll,
  viewAllLabel,
  trailing = null,
  className = '',
}) {
  const { t, dir } = useLang();
  return (
    <div className={`flex items-end justify-between gap-3 mb-2.5 ${className}`}>
      <div className="min-w-0">
        <h3 className="section-title truncate">
          {title}
        </h3>
        {subtitle ? (
          <p className="page-note truncate">{subtitle}</p>
        ) : null}
      </div>

      {trailing}

      {onViewAll ? (
        <button
          type="button"
          onClick={onViewAll}
          className="section-more"
        >
          {viewAllLabel ?? t('list.viewAll')} <ChevronLeft size={14} className={dir === 'ltr' ? 'rotate-180' : ''} />
        </button>
      ) : null}
    </div>
  );
}