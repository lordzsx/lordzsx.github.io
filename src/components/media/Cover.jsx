import { forwardRef, useEffect, useState } from 'react';

/**
 * A bare cover for places that draw their own frame. A picture that is missing
 * or refuses to load shows the title's initial, like every other card, instead
 * of the browser's broken-picture mark.
 */
/** @type {import('react').ForwardRefExoticComponent<any>} */
const Cover = forwardRef(function Cover(/** @type {any} */ { src, title = '', ...rest }, ref) {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  if (!src || broken) {
    return <span className="cover-initial" aria-hidden="true">{[...title.trim()][0]?.toUpperCase() || '?'}</span>;
  }
  return <img ref={ref} src={src} alt="" decoding="async" onError={() => setBroken(true)} {...rest} />;
});

export default Cover;
