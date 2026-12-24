import mark from '@/assets/zord-mark.webp';

/**
 * The My Zord signature on a news picture: the torn edge of the logo's Z, with
 * the logo sitting on it. Fills the bottom of a relative box. The strip below
 * the edge takes the colour of the card it opens into.
 */
const EDGE = '0,64 330,40 318,58 352,36 700,14 684,34 726,10 1080,-14';

export default function ZordSeam() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-[4] block h-[13%] text-card">
      <svg viewBox="0 0 1080 80" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible rtl:-scale-x-100">
        <defs>
          <linearGradient id="zord-seam"><stop stopColor="#9d1022" /><stop offset=".5" stopColor="#ff2a22" /><stop offset="1" stopColor="#ffb25a" /></linearGradient>
        </defs>
        <polygon points={`${EDGE} 1080,84 0,84`} fill="hsl(var(--card))" />
        <polyline points={EDGE} fill="none" stroke="url(#zord-seam)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      <img src={mark} alt="" decoding="async" className="absolute bottom-1 end-3 h-[52px] w-auto max-w-none" />
    </span>
  );
}
