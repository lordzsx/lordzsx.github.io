// Where the chat lives inside My Zord.
const BASE = '/chat';
/** An address inside the chat pages. */
export const at = (path = '') => BASE + path;
export const onChat = () => /^\/chat(\/|$)/.test(window.location.pathname);
/** A chat's id, which is how its page is told from the others. */
export const isChatId = (text) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text || '');
/** The link a member gives to people who want to add them. */
export const myLink = (handle) => `https://lordzsx.github.io${at(`/u/${handle}`)}`;

/** Addresses of the old social section, still written in notifications the server sends. */
export function oldAddress(pathname, search = '') {
  const [, , view = '', id = ''] = pathname.split('/');
  if (view === 'chat' && id) return at(`/${id}`) + search;
  if (view === 'u' && id) return at(`/u/${id}`);
  if (view === 'alerts' || view === 'people') return at('/people');
  return view === 'settings' ? at('/settings') : at();
}
