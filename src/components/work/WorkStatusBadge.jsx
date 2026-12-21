import { useLang } from '@/lib/i18n';

const TONES = {
  ONGOING:    { color: '#34d399', background: 'rgba(52,211,153,0.10)', border: 'rgba(52,211,153,0.26)' },
  ON_HIATUS:  { color: '#fbbf24', background: 'rgba(251,191,36,0.11)', border: 'rgba(251,191,36,0.30)' },
  FINISHED:   { color: '#a1a1aa', background: 'rgba(161,161,170,0.10)', border: 'rgba(161,161,170,0.24)' },
  UPCOMING:   { color: '#60a5fa', background: 'rgba(96,165,250,0.10)', border: 'rgba(96,165,250,0.26)' },
  CANCELLED:  { color: '#fb7185', background: 'rgba(251,113,133,0.10)', border: 'rgba(251,113,133,0.26)' },
};

export default function WorkStatusBadge({ status, className = '' }) {
  const { t } = useLang();
  if (!status?.code) return null;

  const tone = TONES[status.code] || TONES.FINISHED;
  const localized = t(status.labelKey || 'animeDetail.status.ongoing');
  const title = status.inferred && status.days
    ? `${localized} — ${t('animeDetail.status.noRecentRelease', { days: status.days })}`
    : localized;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[9.5px] leading-none ${className}`}
      style={{ color: tone.color, background: tone.background, borderColor: tone.border }}
      title={title}
      aria-label={title}
      dir="ltr"
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ background: tone.color, boxShadow: `0 0 8px ${tone.color}` }}
      />
      <span className="font-black tracking-[0.08em]">{status.code}</span>
    </span>
  );
}
