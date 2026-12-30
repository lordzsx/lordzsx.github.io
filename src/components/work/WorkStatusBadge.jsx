import { Activity, Ban, CheckCircle2, Clock3, PauseCircle } from 'lucide-react';
import { KIND_BADGE, mangaKind, typeNameIn } from '@/lib/workKind';
import { useLang } from '@/lib/i18n';

const TONES = {
  ONGOING: {
    color: '#4ade80',
    background: 'linear-gradient(135deg, rgba(34,197,94,0.24), rgba(22,163,74,0.08))',
    border: 'rgba(74,222,128,0.48)',
    shadow: '0 0 18px -6px rgba(34,197,94,0.75), inset 0 1px 0 rgba(255,255,255,0.18)',
    Icon: Activity,
    pulse: true,
  },
  ON_HIATUS: {
    color: '#facc15',
    background: 'linear-gradient(135deg, rgba(234,179,8,0.25), rgba(202,138,4,0.08))',
    border: 'rgba(250,204,21,0.50)',
    shadow: '0 0 18px -7px rgba(234,179,8,0.70), inset 0 1px 0 rgba(255,255,255,0.16)',
    Icon: PauseCircle,
    pulse: false,
  },
  FINISHED: {
    color: '#f87171',
    background: 'linear-gradient(135deg, rgba(239,68,68,0.24), rgba(185,28,28,0.08))',
    border: 'rgba(248,113,113,0.48)',
    shadow: '0 0 16px -7px rgba(239,68,68,0.72), inset 0 1px 0 rgba(255,255,255,0.14)',
    Icon: CheckCircle2,
    pulse: false,
  },
  UPCOMING: {
    color: '#c084fc',
    background: 'linear-gradient(135deg, rgba(168,85,247,0.24), rgba(126,34,206,0.08))',
    border: 'rgba(192,132,252,0.48)',
    shadow: '0 0 18px -7px rgba(168,85,247,0.72), inset 0 1px 0 rgba(255,255,255,0.16)',
    Icon: Clock3,
    pulse: false,
  },
  CANCELLED: {
    color: '#9ca3af',
    background: 'linear-gradient(135deg, rgba(107,114,128,0.24), rgba(75,85,99,0.08))',
    border: 'rgba(156,163,175,0.45)',
    shadow: '0 0 18px -7px rgba(107,114,128,0.65), inset 0 1px 0 rgba(255,255,255,0.15)',
    Icon: Ban,
    pulse: false,
  },
};

/** The work's type (TV, Movie, Manhwa…). Comics take the colour of their origin. */
export function WorkTypeBadge({ label, item, section = 'anime', small = false }) {
  const { lang } = useLang();
  if (!label) return null;
  const kind = section === 'anime' ? null : mangaKind(item);
  return (
    <span dir="auto" className={`work-badge rounded-full border border-white/10 font-bold ${small ? 'work-badge--sm' : 'px-2 py-0.5 text-[10px]'} ${kind ? KIND_BADGE[kind] : 'bg-white/10 text-white/60'}`}>
      {typeNameIn(label, lang)}
    </span>
  );
}

/** `small` is the same badge sized for a card in a grid. */
export default function WorkStatusBadge({ status, small = false, className = '' }) {
  const { t } = useLang();
  if (!status?.code) return null;

  const tone = TONES[status.code] || TONES.FINISHED;
  const localized = t(status.labelKey || 'animeDetail.status.ongoing');
  const title = status.inferred && status.days
    ? `${localized} — ${t('animeDetail.status.noRecentRelease', { days: status.days })}`
    : localized;
  const Icon = tone.Icon;

  return (
    <span
      className={`work-badge relative inline-flex shrink-0 items-center overflow-hidden whitespace-nowrap rounded-full border leading-none ${small ? 'work-badge--sm' : 'gap-1.5 px-2.5 py-[5px] text-[9.5px]'} ${className}`}
      style={{
        color: tone.color,
        background: tone.background,
        borderColor: tone.border,
        boxShadow: tone.shadow,
        // A grid holds dozens of these; blur is only worth its cost on the work page.
        ...(small ? null : { backdropFilter: 'blur(10px) saturate(140%)', WebkitBackdropFilter: 'blur(10px) saturate(140%)' }),
      }}
      title={title}
      aria-label={title}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(110deg, rgba(255,255,255,0.16), transparent 42%)' }}
      />
      <Icon
        size={small ? 9 : 10}
        strokeWidth={2.6}
        className={`relative z-10 shrink-0 ${tone.pulse ? 'animate-pulse' : ''}`}
        style={{ filter: `drop-shadow(0 0 5px ${tone.color}88)` }}
      />
      <span className="relative z-10 work-badge-word font-black">{localized}</span>
    </span>
  );
}
