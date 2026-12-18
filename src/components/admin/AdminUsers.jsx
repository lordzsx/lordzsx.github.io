import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { logAudit, roleRank } from '@/lib/auditLog';
import { ROLES, PERMISSIONS, roleLabel } from '@/lib/adminPermissions';
import { useLang } from '../../lib/i18n';

// Permission management interface: list users, change their adminRole, toggle
// granular permissions, and suspend/unsuspend accounts. Every change is logged
// to the AuditLog. A client-side privilege guard prevents editing users of
// equal or higher rank (full server-side enforcement requires Builder+).
export default function AdminUsers() {
  const { t, dir } = useLang();
  const [users, setUsers] = useState([]);
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);

  const load = async () => {
    setLoading(true);
    const [u, m] = await Promise.all([
      base44.entities.User.list('-created_date', 200).catch(() => []),
      base44.auth.me().catch(() => null),
    ]);
    setUsers(u); setMe(m); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const myRank = () => (me ? roleRank(me.adminRole || me.role) : 0);

  const apply = async (u, patch, actionCode, summary) => {
    if (me && u.id !== me.id && myRank() <= roleRank(u.adminRole || u.role)) {
      alert(t('adminUsers.cannotEditEqualOrHigher'));
      return;
    }
    setBusy(u.id);
    const prev = { role: u.role, adminRole: u.adminRole, permissions: u.permissions || [], suspended: u.suspended || false };
    try {
      await base44.entities.User.update(u.id, patch);
      await logAudit({
        action: actionCode, targetType: 'user', targetId: u.id, targetLabel: u.email,
        changes: summary, previousState: JSON.stringify(prev), newState: JSON.stringify(patch),
        severity: 'warning',
      });
      await load();
    } catch (e) {
      alert(t('adminUsers.updateFailed', { err: e?.message || e }));
    }
    setBusy(null);
  };

  const setRole = (u, role) => {
    const builtIn = role === 'user' ? 'user' : 'admin';
    apply(u, { adminRole: role, role: builtIn }, 'ROLE_CHANGED', t('adminUsers.roleChangedTo', { role: roleLabel(role) }));
  };
  const togglePerm = (u, code) => {
    const perms = Array.isArray(u.permissions) ? u.permissions : [];
    const next = perms.includes(code) ? perms.filter(p => p !== code) : [...perms, code];
    apply(u, { permissions: next }, 'PERMISSION_CHANGED', next.includes(code) ? t('adminUsers.grantPermission', { code }) : t('adminUsers.revokePermission', { code }));
  };
  const toggleSuspend = (u) => {
    apply(u, { suspended: !u.suspended }, 'USER_SUSPENDED', u.suspended ? t('adminUsers.accountUnsuspended') : t('adminUsers.accountSuspended'));
  };

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div className="space-y-2" dir={dir}>
      {users.map(u => {
        const isMe = me && u.id === me.id;
        const locked = !isMe && myRank() <= roleRank(u.adminRole || u.role);
        return (
          <div key={u.id} className="rounded-2xl bg-card border border-border/40 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-9 h-9 rounded-full bg-muted/30 flex items-center justify-center text-sm font-black text-foreground">
                {(u.email || '?')[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-foreground line-clamp-1">{u.email}</p>
                <p className="text-[10px] text-muted-foreground">{roleLabel(u.adminRole)}{isMe ? ` · ${t('adminUsers.you')}` : ''}</p>
              </div>
              {u.suspended && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-500/20 text-red-400">{t('adminUsers.suspended')}</span>}
            </div>

            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] text-muted-foreground w-10">{t('adminUsers.roleLabel')}</span>
              <select
                value={u.adminRole || 'user'}
                disabled={locked || busy === u.id}
                onChange={e => setRole(u, e.target.value)}
                className="flex-1 bg-muted/20 border border-border/30 rounded-lg px-2 py-1.5 text-xs text-foreground outline-none disabled:opacity-50"
              >
                {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-2">
              {PERMISSIONS.map(p => {
                const on = Array.isArray(u.permissions) && u.permissions.includes(p.code);
                return (
                  <button
                    key={p.code}
                    disabled={locked || busy === u.id}
                    onClick={() => togglePerm(u, p.code)}
                    className={`px-2 py-1 rounded-full text-[10px] font-medium border transition-all disabled:opacity-50 ${on ? 'bg-primary/15 text-primary border-primary/30' : 'bg-muted/10 text-muted-foreground border-border/30'}`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {!isMe && (
              <button
                disabled={locked || busy === u.id}
                onClick={() => toggleSuspend(u)}
                className={`text-[10px] font-bold px-3 py-1 rounded-lg border disabled:opacity-50 ${u.suspended ? 'border-primary/30 text-primary' : 'border-red-500/30 text-red-400'}`}
              >
                {u.suspended ? t('adminUsers.unsuspendAccount') : t('adminUsers.suspendAccount')}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}