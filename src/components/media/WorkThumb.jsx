import { useState } from 'react';
import { usePrimaryCover } from '@/lib/covers';

/**
 * A small plain picture of a work, for lists and sheets that draw their own
 * row. Shows the newest cover; `src`, often the cover saved with the row, stands
 * in while that is unknown or dead.
 * @param {any} props
 */
export default function WorkThumb({ section = 'anime', workId, src, alt = '', ...rest }) {
  const newest = usePrimaryCover(section, workId);
  const [dead, setDead] = useState('');
  const shown = newest && newest !== dead ? newest : src;
  if (!shown) return null;
  return <img src={shown} alt={alt} loading="lazy" decoding="async" onError={() => { if (shown !== src) setDead(shown); }} {...rest} />;
}
