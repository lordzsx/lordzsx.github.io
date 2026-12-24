/** The network's own sign: a speech bubble cut by a Z, in the member's accent. */
export default function Mark({ size = 34, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="70 82 372 372" aria-hidden="true" className={`shrink-0 text-primary ${className}`}>
      <path d="M256 92c-101 0-180 66-180 152 0 49 26 93 67 121 5 4 8 10 7 16l-6 46c-2 11 9 19 19 14l56-29c5-3 11-4 17-3 7 1 13 1 20 1 101 0 180-66 180-152S357 92 256 92z" fill="currentColor" />
      <path d="M182 184h150l-86 76h84l-150 86 44-66h-70l78-66h-66z" fill="hsl(var(--primary-foreground))" />
    </svg>
  );
}
