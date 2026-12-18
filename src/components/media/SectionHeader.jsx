import { useLang } from '@/lib/i18n';

/**
 * One section header for every row: 15px bold title, optional subtitle,
 * and the "view all" action aligned to the end of the line.
 */
export default function SectionHeader({
  emoji,
  title,
  subtitle,
  onViewAll,
  viewAllLabel,
  trailing = null,
  className = '',
}) {
  const { t } = useLang();
  return (
    <div className={`flex items-end justify-between gap-3 mb-2.5 ${className}`}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-black leading-tight text-foreground truncate">
          {emoji ? `${emoji} ` : ''}{title}
        </h3>
        {subtitle ? (
          <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{subtitle}</p>
        ) : null}
      </div>

      {trailing}

      {onViewAll ? (
        <button
          type="button"
          onClick={onViewAll}
          className="flex-shrink-0 text-[11px] font-bold text-primary active:opacity-70 transition-opacity"
        >
          {viewAllLabel ?? t('list.viewAll')}
        </button>
      ) : null}
    </div>
  );
}