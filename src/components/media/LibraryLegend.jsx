import { useLibraryIndex } from '@/lib/libraryMarks';

const LEGEND = [
  { label: 'أشاهد / أقرأ', color: '#22c55e' },
  { label: 'مكتمل', color: '#DC143C' },
  { label: 'لاحقاً', color: '#3b82f6' },
  { label: 'معلّق', color: '#f97316' },
  { label: 'متروك', color: '#6b7280' },
];

/** Explains the colour of the small library marks on work cards. */
export default function LibraryLegend({ className = '' }) {
  const index = useLibraryIndex();
  if (!index.size) return null;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-muted-foreground ${className}`} dir="rtl">
      <span className="font-bold text-foreground/70">علامة المكتبة:</span>
      {LEGEND.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full" style={{ background: item.color, boxShadow: `0 0 6px ${item.color}88` }} />
          {item.label}
        </span>
      ))}
    </div>
  );
}
