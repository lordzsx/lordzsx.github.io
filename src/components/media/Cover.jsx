import { forwardRef, useEffect, useState } from 'react';
import { usePrimaryCover } from '@/lib/covers';

/**
 * A bare cover for places that draw their own frame. A picture that is missing
 * or refuses to load shows the title's initial, like every other card, instead
 * of the browser's broken-picture mark. With `section` and `workId` it shows the
 * work's newest cover, and `src` stands in while that is unknown or dead.
 */
/** @type {import('react').ForwardRefExoticComponent<any>} */
const Cover = forwardRef(function Cover(/** @type {any} */ { src: given, title = '', section = 'anime', workId = null, ...rest }, ref) {
  const newest = usePrimaryCover(section, workId);
  const [dead, setDead] = useState('');
  const src = newest && newest !== dead ? newest : given;
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  if (!src || broken) {
    return <span className="cover-initial" aria-hidden="true">{[...title.trim()][0]?.toUpperCase() || '?'}</span>;
  }
  return <img ref={ref} src={src} alt="" decoding="async" onError={() => (src === given ? setBroken(true) : setDead(src))} {...rest} />;
});

export default Cover;
