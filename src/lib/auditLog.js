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
