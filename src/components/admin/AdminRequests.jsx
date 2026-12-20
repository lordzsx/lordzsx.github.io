import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { logAudit } from '@/lib/auditLog';
import { roleLabel, permLabel } from '@/lib/adminPermissions';
import { Check, X, Loader2, Inbox } from 'lucide-react';
import { useLang } from '../../lib/i18n';

// Permission-request review queue. Pending requests surface first. Approving a
// request auto-grants the requested permission to the user's account. Every
// review is logged to the AuditLog.
export default function AdminRequests() {
  const { t, lang, dir } = useLang();
  const [reqs, setReqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);

  const load = async () => {
    setLoading(true);
    const all = await base44.entities.PermissionRequest.list('-created_date', 200).catch(() => []);
    all.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
    setReqs(all); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const review = async (r, status) => {
    setBusy(r.id);
    let me = null;
    try { me = await base44.auth.me(); } catch {}
    try {
      await base44.entities.PermissionRequest.update(r.id, {
        status,
        reviewedByUserId: me?.id || null,
        reviewedByEmail: me?.email || null,
        reviewedAt: new Date().toISOString(),
        reviewNote: null,
      });
      // On approval, grant the requested permission to the user's account.
      if (status === 'approved') {
        const users = await base44.entities.User.list('-created_date', 200).catch(() => []);
        const target = users.find(u => u.email === r.requesterEmail);
        if (target) {
          const perms = Array.isArray(target.permissions) ? target.permissions : [];
          if (!perms.includes(r.requestedPermission)) {
            await base44.entities.User.update(target.id, { permissions: [...perms, r.requestedPermission] });
          }
        }
      }
      await logAudit({
        action: 'REQUEST_REVIEWED', targetType: 'user', targetId: r.id, targetLabel: r.requesterEmail,
        changes: t('adminRequests.permissionRequestChanged', { status, perm: r.requestedPermission }), previousState: 'pending', newState: status,
        severity: status === 'approved' ? 'info' : 'warning',
      });
      await load();
    } catch (e) {
      alert(t('adminRequests.reviewFailed', { err: e?.message || e }));
    }
    setBusy(null);
  };

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin" /></div>;
  if (reqs.length === 0) return (
    <div className="flex flex-col items-center justify-center py-20 gap-2" dir={dir}>
      <Inbox size={32} className="text-muted-foreground/20" />
      <p className="text-sm text-muted-foreground">{t('adminRequests.noRequests')}</p>
    </div>
  );

  return (
    <div className="space-y-2" dir={dir}>
      {reqs.map(r => (
        <div key={r.id} className="rounded-2xl bg-card border border-border/40 p-3">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${r.status === 'pending' ? 'bg-yellow-500/20 text-yellow-400' : r.status === 'approved' ? 'bg-primary/20 text-primary' : 'bg-red-500/20 text-red-400'}`}>
              {r.status === 'pending' ? t('adminRequests.statusPending') : r.status === 'approved' ? t('adminRequests.statusApproved') : t('adminRequests.statusRejected')}
            </span>
            <p className="text-sm font-bold text-foreground flex-1">{r.requesterEmail}</p>
          </div>
          <p className="text-xs text-foreground/80">
            {t('adminRequests.requested')} <span className="font-bold">{permLabel(r.requestedPermission)}</span>
            {r.requestedRole ? ` · ${t('adminRequests.role', { role: roleLabel(r.requestedRole) })}` : ''}
          </p>
          {r.reason && <p className="text-[11px] text-muted-foreground mt-1 bg-muted/20 rounded-lg p-2">{r.reason}</p>}
          <p className="text-[10px] text-muted-foreground/60 mt-1">{new Date(r.created_date).toLocaleString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn')}</p>
          {r.status === 'pending' ? (
            <div className="flex gap-2 mt-2">
              <button
                disabled={busy === r.id}
                onClick={() => review(r, 'approved')}
                className="flex-1 h-9 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
              >
                {busy === r.id ? <Loader2 size={14} className="animate-spin" /> : <><Check size={14} /> {t('adminRequests.approve')}</>}
              </button>
              <button
                disabled={busy === r.id}
                onClick={() => review(r, 'rejected')}
                className="flex-1 h-9 rounded-xl border border-red-500/30 text-red-400 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <X size={14} /> {t('adminRequests.reject')}
              </button>
            </div>
          ) : (
            <p className="text-[10px] text-muted-foreground mt-1">{t('adminRequests.reviewedBy', { email: r.reviewedByEmail || '—' })}</p>
          )}
        </div>
      ))}
    </div>
  );
}