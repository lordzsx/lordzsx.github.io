import { useId } from 'react';

/**
 * Orion's mark: the hunter's belt inside a ring. Three stars on a diagonal and
 * one brighter star at the centre, so it still reads at 18px in the header.
 */
export default function OrionMark({ size = 22, className = '', flat = false }) {
  const id = useId().replace(/:/g, '');
  const paint = flat ? 'currentColor' : `url(#${id})`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {!flat && (
        <defs>
          <linearGradient id={id} x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
            <stop stopColor="#a78bfa" />
            <stop offset="0.55" stopColor="#8b5cf6" />
            <stop offset="1" stopColor="#e9d5ff" />
          </linearGradient>
        </defs>
      )}
      <circle cx="12" cy="12" r="8.4" stroke={paint} strokeWidth="1.7" opacity="0.85" />
      <path d="M12 8.1l0.95 2.95L15.9 12l-2.95 0.95L12 15.9l-0.95-2.95L8.1 12l2.95-0.95z" fill={paint} />
      <circle cx="6.1" cy="15.9" r="1.05" fill={paint} opacity="0.9" />
      <circle cx="17.9" cy="8.1" r="1.05" fill={paint} opacity="0.9" />
    </svg>
  );
}
