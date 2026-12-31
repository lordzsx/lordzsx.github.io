import { useLibraryIndex } from '@/lib/libraryMarks';
import { UPCOMING_COLOR } from '@/lib/smartStatus';
import { useLang } from '@/lib/i18n';

function legendItems(t) {
  return [
    { label: t('libraryLegend.watchingReading'), color: '#22c55e' },
    { label: t('libraryLegend.completed'), color: '#DC143C' },
    { label: t('libraryLegend.planned'), color: '#3b82f6' },
    { label: t('library.status.comingSoon'), color: UPCOMING_COLOR },
    { label: t('libraryLegend.onHold'), color: '#f97316' },
    { label: t('libraryLegend.dropped'), color: '#6b7280' },
  ];
}

/** Explains the colour of the small library marks on work cards. */
export default function LibraryLegend({ className = '' }) {
  const { t, dir } = useLang();
  const index = useLibraryIndex();
  if (!index.size) return null;
  const LEGEND = legendItems(t);
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-muted-foreground ${className}`} dir={dir}>
      <span className="font-bold text-foreground/70">{t('libraryLegend.title')}</span>
      {LEGEND.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: item.color, boxShadow: `0 0 6px ${item.color}88` }} />
          {item.label}
        </span>
      ))}
    </div>
  );
}
