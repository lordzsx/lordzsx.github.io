import { base44 } from '@/api/base44Client';

// ── Phase 9 Audit Log & Permission Tracking ─────────────────────────────────
// Append-only administrative audit log. The AuditLog entity is RLS-locked:
//   create / read  → admin only
//   update         → impossible rule (no record matches) → no one can modify
//   delete         → false → no one can delete
// Normal users cannot read or write audit records. Full server-side immutability
// of "never modify" is enforced here via RLS; deeper multi-record authorization
// (e.g. preventing the last Owner demotion) requires a Builder+ backend function.
//
// Every privileged action in the Administration UI should call logAudit() so the
// event is recorded with: who, their role, what changed, previous/new state,
// result, and timestamp (created_date is stamped automatically).

export async function logAudit({
  action,
  targetType,
  targetId,
  targetLabel,
  changes,
  previousState,
  newState,
  result = 'success',
  source = 'ui',
  severity = 'info',
  relatedId,
}) {
  try {
    let me = null;
    try { me = await base44.auth.me(); } catch {}
    await base44.entities.AuditLog.create({
      actorUserId: me?.id || 'system',
      actorEmail: me?.email || 'system',
      actorRole: me?.adminRole || me?.role || null,
      action,
      targetType: targetType || null,
      targetId: targetId || null,
      targetLabel: targetLabel || null,
      changes: changes || null,
      previousState: previousState || null,
      newState: newState || null,
      result,
      source,
      severity,
      relatedId: relatedId || null,
    });
    return true;
  } catch (e) {
    // Audit logging must never break the calling action.
    console.warn('Audit log write failed:', e?.message || e);
    return false;
  }
}

// Whether the current user may access the Administration system.
// Admins (built-in role) OR any non-"user" adminRole qualify.
export async function canAccessAdmin() {
  try {
    const me = await base44.auth.me();
    if (!me) return false;
    if (me.role === 'admin') return true;
    if (me.adminRole && me.adminRole !== 'user') return true;
    return false;
  } catch {
    return false;
  }
}

// Hierarchy rank for privilege-escalation guards (higher = more powerful).
const RANK = { owner: 4, super_admin: 3, admin: 2, moderator: 1, user: 0 };
export function roleRank(role) {
  return RANK[role] ?? 0;
}

// Permission check: user has a permission either via explicit grant or by
// being an owner (full access). super_admin/admin get it only if explicitly
// granted in their permissions array — nothing automatic except owner.
export function hasPermission(user, perm) {
  if (!user) return false;
  if (user.adminRole === 'owner') return true;
  if (Array.isArray(user.permissions) && user.permissions.includes(perm)) return true;
  return false;
}