import brand from '@/social-app/brand.json';

// The same pages run in two places: as the section /social of My Zord, and as
// the social network's own site, whose page carries data-social-app.
export const STANDALONE = typeof document !== 'undefined' && 'socialApp' in document.documentElement.dataset;
/** The social network's own site, seen from My Zord. */
export const APP = { name: brand.name, href: `/${brand.slug}/` };
const BASE = STANDALONE ? '' : '/social';
/** An address inside the social pages, wherever they are running. */
export const at = (path = '') => (BASE + path) || '/';
/** Is the reader on a social page right now? */
export const onSocial = () => STANDALONE || /^\/social(\/|$)/.test(window.location.pathname);
