import { useEffect, useState } from 'react';
import { usePrimaryCover, workCovers } from '@/lib/covers';

/**
 * Covers of one work for its own page: `image` is the newest one (or the page's
 * own picture until it is known) and `covers` all of them, newest first, as
 * { src, thumb, full, volume }.
 */
export function useWorkCovers(section, workId, own) {
  const [state, setState] = useState({ key: '', list: [] });
  const [dead, setDead] = useState('');
  const newest = usePrimaryCover(section, workId);
  const key = `${section}:${workId}`;

  useEffect(() => {
    let on = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      workCovers(section, workId).then((list) => { if (on) setState({ key, list }); }).catch(() => {});
    };
    load();
    const timer = setInterval(load, 10 * 60 * 1000);
    return () => { on = false; clearInterval(timer); };
  }, [section, workId, key]);

  const image = newest && newest !== dead ? newest : own || null;
  const list = state.key === key ? state.list : [];
  const covers = list.length ? list : image ? [{ src: image, thumb: image, full: image, volume: null }] : [];
  /** True when another picture is left to try. */
  const onDead = () => { if (image && image !== own) { setDead(image); return true; } return false; };
  return { image, covers, onDead };
}
