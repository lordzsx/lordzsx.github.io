import { Activity, Ban, CheckCircle2, Clock3, PauseCircle } from 'lucide-react';
import { useLang } from '@/lib/i18n';

const TONES = {
  ONGOING: {
    color: '#5eead4',
    background: 'linear-gradient(135deg, rgba(45,212,191,0.24), rgba(16,185,129,0.08))',
    border: 'rgba(94,234,212,0.48)',
    shadow: '0 0 18px -6px rgba(45,212,191,0.75), inset 0 1px 0 rgba(255,255,255,0.18)',
    Icon: Activity,
    pulse: true,
  },
  ON_HIATUS: {
    color: '#fcd34d',
    background: 'linear-gradient(135deg, rgba(251,191,36,0.25), rgba(245,158,11,0.08))',
    border: 'rgba(252,211,77,0.50)',
    shadow: '0 0 18px -7px rgba(251,191,36,0.70), inset 0 1px 0 rgba(255,255,255,0.16)',
    Icon: PauseCircle,
    pulse: false,
  },
  FINISHED: {
    color: '#d4d4d8',
    background: 'linear-gradient(135deg, rgba(212,212,216,0.18), rgba(113,113,122,0.07))',
    border: 'rgba(212,212,216,0.36)',
    shadow: '0 0 16px -8px rgba(212,212,216,0.55), inset 0 1px 0 rgba(255,255,255,0.14)',
    Icon: CheckCircle2,
    pulse: false,
  },
  UPCOMING: {
    color: '#7dd3fc',
    background: 'linear-gradient(135deg, rgba(56,189,248,0.24), rgba(37,99,235,0.08))',
    border: 'rgba(125,211,252,0.48)',
    shadow: '0 0 18px -7px rgba(56,189,248,0.72), inset 0 1px 0 rgba(255,255,255,0.16)',
    Icon: Clock3,
    pulse: false,
  },
  CANCELLED: {
    color: '#fda4af',
    background: 'linear-gradient(135deg, rgba(251,113,133,0.25), rgba(225,29,72,0.08))',
    border: 'rgba(253,164,175,0.48)',
    shadow: '0 0 18px -7px rgba(251,113,133,0.70), inset 0 1px 0 rgba(255,255,255,0.15)',
    Icon: Ban,
    pulse: false,
  },
};

export default function WorkStatusBadge({ status, className = '' }) {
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
      className={`relative inline-flex shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full border px-2.5 py-[5px] text-[9.5px] leading-none ${className}`}
      style={{
        color: tone.color,
        background: tone.background,
        borderColor: tone.border,
        boxShadow: tone.shadow,
        backdropFilter: 'blur(10px) saturate(140%)',
        WebkitBackdropFilter: 'blur(10px) saturate(140%)',
      }}
      title={title}
      aria-label={title}
      dir="ltr"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(110deg, rgba(255,255,255,0.16), transparent 42%)' }}
      />
      <Icon
        size={10}
        strokeWidth={2.6}
        className={`relative z-10 shrink-0 ${tone.pulse ? 'animate-pulse' : ''}`}
        style={{ filter: `drop-shadow(0 0 5px ${tone.color}88)` }}
      />
      <span className="relative z-10 font-black tracking-[0.12em]">{status.code.replace('_', ' ')}</span>
    </span>
  );
}
