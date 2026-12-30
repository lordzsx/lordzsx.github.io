/**
 * The torn edge of the logo's Z, drawn between a news picture and its story.
 * It has its own strip, so it never covers the picture.
 */
const EDGE = '0,64 330,40 318,58 352,36 700,14 684,34 726,10 1080,-14';

export default function ZordSeam() {
  return (
    <span aria-hidden="true" className="news-seam">
      <svg viewBox="0 0 1080 80" preserveAspectRatio="none" className="rtl:-scale-x-100">
        <defs>
          <linearGradient id="zord-seam"><stop stopColor="#9d1022" /><stop offset=".5" stopColor="#ff2a22" /><stop offset="1" stopColor="#ffb25a" /></linearGradient>
        </defs>
        <polygon points={`${EDGE} 1080,84 0,84`} fill="currentColor" />
        <polyline points={EDGE} fill="none" stroke="url(#zord-seam)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  );
}
