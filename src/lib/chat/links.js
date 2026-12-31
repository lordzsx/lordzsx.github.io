// What a link between two members means. Being friends takes both sides, which
// the database keeps as two one-way rows; here they become one plain state.

/**
 * friend | asked (I wait for them) | asks (they wait for me) | none
 * @param {{ out?: string | null, back?: string | null }} [link]
 */
export function standing({ out, back } = {}) {
  if (out === 'accepted' && back === 'accepted') return 'friend';
  if (out) return 'asked';
  return back ? 'asks' : 'none';
}
/** They want me and I already wanted them: nothing is left to ask. */
export const settled = ({ out, back }) => !!out && back === 'pending';

export function sortLinks(all) {
  const by = { friend: [], asked: [], asks: [], none: [] };
  all.forEach((l) => by[standing(l)].push(l.person));
  return { friends: by.friend, asked: by.asked, asks: by.asks };
}
