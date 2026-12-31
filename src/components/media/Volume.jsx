import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import WorkStatusBadge, { WorkTypeBadge } from '@/components/work/WorkStatusBadge';

/** Publication-state colours, the same ones the work page badge uses. */
export const PUBLICATION_TONES = {
  ONGOING: '#22c55e', FINISHED: '#ef4444', UPCOMING: '#a855f7',
  ON_HIATUS: '#eab308', CANCELLED: '#6b7280',
};

/** "12 حلقة" / "3 فصول" / "12 episodes" — a total, never a release number. */
export function countLabel(n, unit, lang) {
  const manga = unit === 'chapter';
  if (lang === 'en') return `${n} ${manga ? 'ch' : 'ep'}`;
  const few = Number(n) >= 3 && Number(n) <= 10;
  return `${n} ${manga ? (few ? 'فصول' : 'فصل') : (few ? 'حلقات' : 'حلقة')}`;
}

/** "الحلقة 12" / "EP 12" — one specific episode or chapter. */
export function releaseLabel(n, unit, lang) {
  const manga = unit === 'chapter';
  if (lang === 'en') return `${manga ? 'CH' : 'EP'} ${n}`;
  return `${manga ? 'الفصل' : 'الحلقة'} ${n}`;
}

export function Score({ value, size = 10 }) {
  if (!value) return null;
  return (
    <span data-score className="obi-score" dir="ltr">
      <Star size={size} fill="currentColor" />
      {Number(value) ? Number(value).toFixed(1) : value}
    </span>
  );
}

/**
 * A work drawn as a manga volume. Everything factual lives on the band (obi):
 * score at the spine side, one main fact at the other end.
 *
 * tone      library colour; the band and the tab take it
 * soon      not released yet; the band is purple whatever the list
 * live      airing right now; the band takes the accent colour
 * progress  0–100; the band fills up
 * newest    the work's newest cover; `image` stands in while it is unknown or dead
 */
export default function Volume({
  image: given, newest = null, title = '', tab, tabIcon: TabIcon, tabAccent = false, corner, score, main,
  tone, soon = false, live = false, progress = null, portrait = false, onError, className = '', children,
}) {
  const [broken, setBroken] = useState(false);
  const [dead, setDead] = useState('');
  const image = newest && newest !== dead ? newest : given;
  const [loaded, setLoaded] = useState(false);
  // A cover whose URL is dead shows the initial, never an empty dark box.
  useEffect(() => { setBroken(false); }, [image]);
  const showImage = !!image && !broken;
  const hasMain = main !== null && main !== undefined && main !== '';
  const hasProgress = progress !== null && progress !== undefined;

  return (
    <span
      className={`vol ${portrait ? 'vol--portrait' : ''} ${className}`}
      data-tone={tone ? '' : undefined}
      data-soon={soon ? '' : undefined}
      data-live={live ? '' : undefined}
      data-progress={hasProgress ? '' : undefined}
      style={tone ? { '--tone': tone } : undefined}
    >
      {showImage ? (
        <>
          <img
            src={image}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={(e) => { if (image !== given) { setDead(image); return; } setBroken(true); onError?.(e); }}
            className={`transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          />
          {!loaded && <span className="shimmer !absolute inset-0" aria-hidden="true" />}
        </>
      ) : (
        <span className="vol-initial" aria-hidden="true">{String(title || '?').charAt(0)}</span>
      )}

      {tab ? (
        <span className="vol-tab" data-accent={tabAccent ? '' : undefined}>
          {TabIcon ? <TabIcon size={10} strokeWidth={3} className="shrink-0" /> : null}
          <span>{tab}</span>
        </span>
      ) : null}
      {corner ? <span className="vol-corner">{corner}</span> : null}

      {(score || hasMain || hasProgress) ? (
        <span className="obi">
          {hasProgress ? <span className="obi-fill" style={{ width: `${Math.max(3, Math.min(100, progress))}%` }} /> : null}
          <Score value={score} />
          {hasMain ? <span className="obi-main">{main}</span> : null}
        </span>
      ) : null}
      {children}
    </span>
  );
}

/** Airing state and type, the same badges as at the top of the work's page. */
export function WorkBadges({ status, type, item, section }) {
  if (!status?.code && !type) return null;
  return (
    <span className="work-badges">
      <WorkStatusBadge status={status} small />
      <WorkTypeBadge label={type} item={item} section={section} small />
    </span>
  );
}

/** Title, badges and one line of facts under a volume. */
export function VolumeText({ title, status, type, item, section, meta, children }) {
  return (
    <span data-card-title className="vol-text block">
      <span className="vol-title zord-title" dir="auto">{title}</span>
      <WorkBadges status={status} type={type} item={item} section={section} />
      {meta ? <span className="vol-meta"><span dir="auto">{meta}</span></span> : null}
      {children}
    </span>
  );
}

/** Loading placeholder with the exact shape of a volume card. */
export function VolumeSkeleton({ className = '', portrait = false }) {
  return (
    <div className={className} aria-hidden="true">
      <span className={`vol ${portrait ? 'vol--portrait' : ''}`}><span className="shimmer !absolute inset-0" /><span className="vol-wait" /></span>
      <span className="mt-2.5 block h-2.5 w-4/5 rounded-sm shimmer" />
      <span className="mt-2 block h-2 w-1/2 rounded-sm shimmer" />
    </div>
  );
}

/** Loading placeholder for a wide work card. */
export function RowCardSkeleton() {
  return (
    <div className="work-row" aria-hidden="true">
      <div className="vol-press">
        <span className="vol"><span className="shimmer !absolute inset-0" /><span className="vol-wait" /></span>
        <span className="work-row-text">
          <span className="block h-3.5 w-3/4 rounded-sm shimmer" />
          <span className="block h-2.5 w-1/2 rounded-sm shimmer" />
        </span>
      </div>
    </div>
  );
}


/** Keeps the place of a card that is drawn right after the page arrives (hooks/useFirstScreen.js). */
export const CardSpace = ({ className = '' }) => <span aria-hidden="true" className={`card-space ${className}`} />;
