import { useEffect, useState } from 'react';

/** Dark fade behind a work page's floating back and share buttons, so headings
    scrolling past never read as one with them. */
export default function TopShade() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(window.scrollY > 40);
    read();
    window.addEventListener('scroll', read, { passive: true });
    return () => window.removeEventListener('scroll', read);
  }, []);
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed lg:hidden inset-x-0 top-0 z-40 transition-opacity duration-200 ${on ? 'opacity-100' : 'opacity-0'}`}
      style={{
        height: 'calc(var(--safe-top) + 84px)',
        background: 'linear-gradient(hsl(var(--background)) 62%, transparent)',
      }}
    />
  );
}
