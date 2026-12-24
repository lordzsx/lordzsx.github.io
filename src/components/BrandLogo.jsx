/**
 * The single My Zord brand lockup used by the header and the system drawer.
 * The mark gets a soft halo in the account colour and a crisp inner ring; the wordmark keeps
 * the two-tone identity but with a subtle gradient instead of flat red.
 */
export function BrandMark({ size = 38, className = '' }) {
  return (
    <span className={`brand-mark relative inline-flex flex-shrink-0 ${className}`} style={{ width: size, height: size }}>
      <span
        aria-hidden="true"
        className="absolute -inset-1 rounded-[15px] opacity-70 blur-[7px] pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgb(var(--neon-rgb) / 0.7) 0%, rgb(var(--neon-rgb) / 0) 72%)' }}
      />
      <img
        decoding="async"
        src="/my-zord-logo.jpg"
        alt=""
        width={size}
        height={size}
        draggable={false}
        className="zord-logo-img relative z-[1] w-full h-full object-cover"
        style={{
          borderRadius: Math.max(9, Math.round(size * 0.28)),
          border: '1px solid rgba(255,255,255,0.18)',
          boxShadow: '0 8px 20px -8px rgba(220,20,60,0.9), inset 0 1px 0 rgba(255,255,255,0.18)',
        }}
      />
    </span>
  );
}

export default function BrandLogo({ size = 38, showText = true, className = '', textClassName = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <BrandMark size={size} />
      {showText && (
        <span
          className={`brand-wordmark font-black select-none ${textClassName}`}
          style={{
            fontSize: size >= 34 ? 19 : 17,
            letterSpacing: 0.35,
            lineHeight: 1,
            background: 'linear-gradient(90deg, #ffffff 0%, #ffffff 42%, color-mix(in srgb, rgb(var(--neon-rgb)) 65%, #fff) 62%, rgb(var(--neon-rgb)) 100%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          My Zord
        </span>
      )}
    </span>
  );
}
