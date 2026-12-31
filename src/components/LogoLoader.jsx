/**
 * Every wait in the app wears the My Zord mark:
 *  - LogoLoader  a whole screen or window on its way, with the official logo
 *  - ZSpinner    a part of a page on its way: the Z of the logo, light running through it
 *  - page-shaped skeletons (ListStates, WorkPageSkeleton, RouteFallback) for content
 * The logo's own styles are in src/boot/boot.css, written into the page itself.
 */
export function ZSpinner({ size = 22, className = '', style = undefined }) {
  return <span aria-hidden="true" className={`z-spin ${className}`} style={{ width: size, height: size, ...style }} />;
}

/** `fill`: 'screen' covers everything, 'box' the nearest positioned parent, '' stays in the flow. */
/** @param {any} props */
export default function LogoLoader({ label = '', note = '', fill = 'screen', size = undefined, percent = 100, className = '', children = null }) {
  const place = fill === 'screen' ? 'fixed inset-0 z-[240] bg-black' : fill === 'box' ? 'absolute inset-0 bg-black' : '';
  return (
    <div role="status" aria-live="polite" className={`logo-loader flex flex-col items-center justify-center gap-5 ${place} ${className}`}>
      <div className="zl" style={/** @type {any} */ ({ '--zl-p': percent, ...(size ? { '--zl-size': `${size}px` } : {}) })} aria-hidden="true">
        <div className="zl-glow" />
        <div className="zl-pic zl-dim" />
        <div className="zl-lit"><div className="zl-pic" /><div className="zl-ray" /></div>
      </div>
      {label ? <p className="zl-text">{label}</p> : <span className="sr-only">My Zord</span>}
      {note ? <p className="-mt-3 px-6 text-center text-[12px] text-white/50">{note}</p> : null}
      {children}
    </div>
  );
}
