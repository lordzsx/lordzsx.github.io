// ── Admin permission catalog ────────────────────────────────────────────────
// Single source of truth for RBAC roles and granular permission codes used by
// the Administration system. Drives the permission-management UI and the
// permission-request modal so labels stay consistent.

export const PERMISSIONS = [
  { code: 'users.view',       label: 'عرض المستخدمين' },
  { code: 'users.manage',     label: 'إدارة المستخدمين والأدوار' },
  { code: 'requests.review',  label: 'مراجعة طلبات الصلاحيات' },
  { code: 'audit.view',       label: 'عرض سجل التدقيق' },
  { code: 'analytics.view',   label: 'عرض تحليلات المنصة' },
  { code: 'content.manage',   label: 'إدارة المحتوى' },
  { code: 'system.settings',  label: 'إعدادات النظام' },
];

export const ROLES = [
  { value: 'owner',      label: 'المالك' },
  { value: 'super_admin', label: 'مشرف عام' },
  { value: 'admin',      label: 'مشرف' },
  { value: 'moderator',  label: 'محرّر' },
  { value: 'user',       label: 'مستخدم' },
];

export function roleLabel(r) {
  return (ROLES.find(x => x.value === r) || {}).label || r || 'مستخدم';
}

export function permLabel(code) {
  return (PERMISSIONS.find(p => p.code === code) || {}).label || code;
}