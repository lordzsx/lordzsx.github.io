/**
 * Who may open the admin page, and which parts of it. Pure rules, no imports.
 *
 * These rules decide what is shown. The database repeats them on its own
 * (is_site_manager, has_admin_view and guard_profile_rank), so changing this
 * file in a browser opens nothing.
 */

/** The parts of the admin page, and what a viewer needs to see each one. */
export const SECTION_PERMISSION = {
  team: null,          // null: managers only
  incidents: null,
  publish: null,
  people: 'users.view',
  stats: 'analytics.view',
  log: 'audit.view',
};
export const VIEW_PERMISSIONS = ['users.view', 'analytics.view', 'audit.view'];

const RANK = { owner: 4, super_admin: 3, admin: 2, moderator: 1, user: 0 };

/** The role that counts. Old accounts carry role = 'admin' with no admin_role. */
export function effectiveRole(profile) {
  const role = profile?.admin_role || profile?.adminRole || 'user';
  if (role === 'user' && profile?.role === 'admin') return 'admin';
  return Object.hasOwn(RANK, role) ? role : 'user';
}
export const rankOf = (profile) => RANK[effectiveRole(profile)];

/** Admin, super admin or owner, and not suspended. */
export const isSiteManager = (profile) => !!profile && !profile.suspended && rankOf(profile) >= RANK.admin;

/**
 * Managers see everything. A moderator is a viewer: only the parts an admin
 * granted, and nothing there can be changed. Everyone else gets no sections.
 */
export function sectionsFor(profile) {
  if (isSiteManager(profile)) return Object.keys(SECTION_PERMISSION);
  if (!profile || profile.suspended || effectiveRole(profile) !== 'moderator') return [];
  const granted = Array.isArray(profile.permissions) ? profile.permissions : [];
  return Object.keys(SECTION_PERMISSION).filter((id) => SECTION_PERMISSION[id] && granted.includes(SECTION_PERMISSION[id]));
}

/** You can only manage accounts below your own rank, and never your own. */
export function canManage(actor, target) {
  return isSiteManager(actor) && !!target && actor.id !== target.id && rankOf(actor) > rankOf(target);
}
/** Roles the actor may hand out: always below their own. */
export function assignableRoles(actor) {
  return isSiteManager(actor) ? Object.keys(RANK).filter((role) => RANK[role] < rankOf(actor)) : [];
}
/** profiles.role is the old two-value column; only real managers carry 'admin'. */
export const builtInRole = (role) => ((RANK[role] ?? 0) >= RANK.admin ? 'admin' : 'user');
