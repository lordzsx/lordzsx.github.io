import { startTransition, useEffect, useState } from 'react';
import { useNavigationType } from 'react-router-dom';
import { afterTurn } from '@/lib/turnState';

/** Pages also put the reader back where they were on a new visit. */
function opensFurtherDown() {
  try {
    const { pathname, search } = window.location;
    return Number(JSON.parse(localStorage.getItem('zord_scroll_positions') || '{}')[pathname + search] || 0) > 200;
  } catch { return false; }
}

// Computers fill the row with cards of about 170px (`.card-grid`), beside the menu.
const columns = () => { const w = window.innerWidth; return w < 640 ? 3 : w < 768 ? 4 : w < 1024 ? 5 : Math.min(12, Math.ceil((w - 90) / 172)); };
const inGrid = () => columns() * Math.max(3, Math.ceil((window.innerHeight - 140) / (window.innerWidth / columns() * 1.7)));
const inRow = () => Math.ceil(window.innerWidth / 110) + 1;

/**
 * A page opens with the cards that fit the screen; the others hold their place
 * (CardSpace) and are drawn once the page has arrived. Returns `show(index)`.
 * Going back draws everything at once, because the reader returns to a place
 * further down.
 */
export function useFirstScreen(kind = 'grid') {
  const back = useNavigationType() === 'POP';
  const [limit, setLimit] = useState(() => (back || opensFurtherDown() ? Infinity : kind === 'row' ? inRow() : inGrid()));
  useEffect(() => {
    if (limit === Infinity) return undefined;
    return afterTurn(() => startTransition(() => setLimit(Infinity)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (index) => index < limit;
}
