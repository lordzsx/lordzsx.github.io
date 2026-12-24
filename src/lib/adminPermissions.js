// Names of roles and of the view permissions an account can ask for. What each
// one opens is decided in adminAccess.js and again in the database.
export const PERMISSIONS = [
  { code: 'users.view', ar: 'عرض الحسابات', en: 'View accounts' },
  { code: 'analytics.view', ar: 'عرض الأرقام', en: 'View statistics' },
  { code: 'audit.view', ar: 'عرض السجل', en: 'View the log' },
];

export const ROLES = [
  { value: 'owner', ar: 'المالك', en: 'Owner' },
  { value: 'super_admin', ar: 'مشرف عام', en: 'Super admin' },
  { value: 'admin', ar: 'مشرف', en: 'Admin' },
  { value: 'moderator', ar: 'مراقب', en: 'Viewer' },
  { value: 'user', ar: 'مستخدم', en: 'User' },
];

const pick = (entry, lang) => entry?.[lang === 'en' ? 'en' : 'ar'];
export const roleLabel = (role, lang) => pick(ROLES.find((r) => r.value === role), lang) || role || pick(ROLES[4], lang);
export const permLabel = (code, lang) => pick(PERMISSIONS.find((p) => p.code === code), lang) || roleLabel(code, lang);
