import { useMemo, useState } from 'react';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useLang } from '@/lib/i18n';
import { logAudit } from '@/lib/auditLog';
import { formatReleaseDate, formatRelativeTime } from '@/lib/relativeTime';
import { PERMISSIONS, permLabel, roleLabel } from '@/lib/adminPermissions';
import { VIEW_PERMISSIONS, assignableRoles, builtInRole, canManage, effectiveRole, isSiteManager, rankOf } from '@/lib/adminAccess';
import { Empty, Failed, Loading, field, plate, quiet, strong, useLoad, useText } from './ui';

const RANK_TONE = { owner: 'bg-[rgb(var(--team))] text-white', super_admin: 'bg-[rgb(var(--team)/0.35)] text-white', admin: 'bg-[rgb(var(--team)/0.2)] text-[rgb(var(--team-ink))]', moderator: 'bg-white/10 text-white/85' };

/** Save, then make sure the database really kept it. */
async function saveAccount(id, patch) {
  const row = await base44.entities.User.update(id, patch);
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (!row || Object.keys(patch).some((key) => !same(row[key], patch[key]))) throw new Error('not_saved');
}

/** What approving a request changes on the account; null when it cannot be granted. */
function grantFor(request, target, me) {
  if (!canManage(me, target)) return null;
  if (request.requestedRole) return assignableRoles(me).includes(request.requestedRole) ? { adminRole: request.requestedRole, role: builtInRole(request.requestedRole) } : null;
  if (!VIEW_PERMISSIONS.includes(request.requestedPermission)) return null;
  const permissions = [...new Set([...(target.permissions || []), request.requestedPermission])];
  return rankOf(target) === 0 ? { permissions, adminRole: 'moderator', role: 'user' } : { permissions };
}

function Account({ user, me, onChange, busy }) {
  const { lang } = useLang();
  const L = useText();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const role = effectiveRole(user);
  const mine = user.id === me.id;
  const editable = canManage(me, user);
  const name = user.fullName || user.email || '?';
  const granted = user.permissions || [];
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex min-h-16 w-full items-center gap-3 px-3.5 py-2.5 text-start">
        <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-white/[0.08] text-[14px] font-black text-white">
          {user.profileImage ? <img src={user.profileImage} alt="" loading="lazy" className="h-full w-full object-cover" /> : name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span dir="auto" className="zord-title block truncate text-[13px] font-black text-white/90">{name}</span>
          <span className="zord-title block truncate text-[12px] text-white/60" dir="ltr">{user.email}</span>
        </span>
        {user.suspended
          ? <span className="shrink-0 rounded-md bg-rose-500/20 px-2 py-1 text-[11px] font-black text-rose-200">{L('موقوف', 'Suspended')}</span>
          : role !== 'user' && <span className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-black ${RANK_TONE[role]}`}>{roleLabel(role, lang)}</span>}
        <ChevronDown size={16} className={`shrink-0 text-white/50 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-3 px-3.5 pb-4">
          <p className="text-[12px] text-white/60">{L('انضم في', 'Joined')} {formatReleaseDate(user.createdDate, lang)}</p>
          {!editable && <p className="text-[12.5px] text-white/70">{mine ? L('هذا حسابك. لا يمكنك تغيير دورك بنفسك.', 'This is your account. You cannot change your own role.') : isSiteManager(me) ? L('رتبة هذا الحساب مساوية لرتبتك أو أعلى، فلا يمكنك تعديله.', 'This account is at or above your rank, so you cannot change it.') : L('يمكنك العرض فقط.', 'You can only view accounts.')}</p>}
          {editable && (
            <>
              <label className="flex items-center gap-3 text-[12.5px] font-bold text-white/80">{L('الدور', 'Role')}
                <select value={role} disabled={busy} onChange={(e) => onChange(user, { adminRole: e.target.value, role: builtInRole(e.target.value) }, 'ROLE_CHANGED', `${roleLabel(role, lang)} > ${roleLabel(e.target.value, lang)}`)} className={`${field} flex-1 bg-[#131013]`}>
                  {assignableRoles(me).map((r) => <option key={r} value={r}>{roleLabel(r, lang)}</option>)}
                </select>
              </label>
              {role === 'moderator' && (
                <fieldset disabled={busy}>
                  <legend className="mb-1 text-[12.5px] font-bold text-white/80">{L('ما يمكنه عرضه في صفحة الإدارة', 'What they can view in the admin page')}</legend>
                  {PERMISSIONS.map((p) => {
                    const on = granted.includes(p.code);
                    return (
                      <label key={p.code} className="flex min-h-11 items-center gap-3 text-[13px] text-white/85">
                        <input type="checkbox" checked={on} className="h-5 w-5 accent-[#d6183a]" onChange={() => onChange(user, { permissions: on ? granted.filter((c) => c !== p.code) : [...granted, p.code] }, 'PERMISSION_CHANGED', `${on ? '-' : '+'} ${permLabel(p.code, lang)}`)} />
                        {permLabel(p.code, lang)}
                      </label>
                    );
                  })}
                </fieldset>
              )}
              {!confirming ? (
                <button type="button" disabled={busy} onClick={() => (user.suspended ? onChange(user, { suspended: false }, 'USER_SUSPENDED', L('إعادة تفعيل', 'Reactivated')) : setConfirming(true))} className={`${quiet} ${user.suspended ? '' : 'text-rose-200'}`}>
                  {busy && <Loader2 size={14} className="animate-spin" />}{user.suspended ? L('أعد تفعيل الحساب', 'Reactivate account') : L('أوقف الحساب', 'Suspend account')}
                </button>
              ) : (
                <div className="space-y-2 rounded-xl border border-rose-400/30 p-3">
                  <p className="text-[12.5px] leading-relaxed text-white/85">{L('سيفقد هذا الحساب أي وصول إلى صفحة الإدارة. يمكنك إعادة تفعيله لاحقًا.', 'This account loses any access to the admin page. You can reactivate it later.')}</p>
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} onClick={() => { setConfirming(false); onChange(user, { suspended: true }, 'USER_SUSPENDED', L('إيقاف', 'Suspended')); }} className={strong}>{L('أوقف الحساب', 'Suspend account')}</button>
                    <button type="button" onClick={() => setConfirming(false)} className={quiet}>{L('ألغِ', 'Cancel')}</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

export default function AdminPeople({ me, onRequestsChanged }) {
  const { lang } = useLang();
  const L = useText();
  const manager = isSiteManager(me);
  const { data, failed, reload } = useLoad(async () => {
    const [users, requests] = await Promise.all([
      base44.entities.User.list('-created_date', 500),
      manager ? base44.entities.PermissionRequest.filter({ status: 'pending' }, '-created_date', 100) : [],
    ]);
    return { users: users.sort((a, b) => rankOf(b) - rankOf(a)), requests };
  });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const users = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.users || []).filter((u) => !needle || `${u.email} ${u.fullName || ''}`.toLowerCase().includes(needle));
  }, [data, q]);
  if (!data) return failed ? <Failed onRetry={reload} /> : <Loading />;

  const guarded = async (id, work) => {
    setBusy(id);
    setError('');
    try { await work(); } catch { setError(L('لم يُحفظ التغيير. ربما تغيّرت رتبة الحساب أو انقطع الاتصال.', 'The change was not saved. The account’s rank may have changed, or the connection dropped.')); }
    reload();
    setBusy('');
  };
  const change = (user, patch, action, changes) => guarded(user.id, async () => {
    await saveAccount(user.id, patch);
    await logAudit({ action, targetType: 'user', targetId: user.id, targetLabel: user.email, changes, newState: JSON.stringify(patch), severity: 'warning' });
  });
  const answer = (request, target, approve) => guarded(request.id, async () => {
    if (approve) await saveAccount(target.id, grantFor(request, target, me));
    await base44.entities.PermissionRequest.update(request.id, { status: approve ? 'approved' : 'rejected', reviewedByUserId: me.id, reviewedByEmail: me.email, reviewedAt: new Date().toISOString() });
    await logAudit({ action: 'REQUEST_REVIEWED', targetType: 'user', targetId: request.id, targetLabel: request.requesterEmail, changes: `${permLabel(request.requestedRole || request.requestedPermission, lang)}: ${approve ? L('قبول', 'approved') : L('رفض', 'rejected')}`, severity: approve ? 'warning' : 'info' });
    onRequestsChanged();
  });

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 px-3 py-2.5 text-[12.5px] font-bold text-rose-200">{error}</p>}
      {data.requests.length > 0 && (
        <section aria-labelledby="admin-requests">
          <h2 id="admin-requests" className="mb-2.5 text-[15px] font-black text-white">{L('طلبات الصلاحية', 'Access requests')}</h2>
          <ul className="space-y-2.5">
            {data.requests.map((r) => {
              const target = data.users.find((u) => u.id === r.userId);
              const possible = !!grantFor(r, target, me);
              return (
                <li key={r.id} className={`${plate} p-3.5`}>
                  <p dir="ltr" className="zord-title break-all text-[13px] font-black text-white/90">{r.requesterEmail}</p>
                  <p className="mt-1 text-[12.5px] text-white/80">{L('يطلب', 'Asks for')}: {permLabel(r.requestedRole || r.requestedPermission, lang)} <span className="text-white/55">{formatRelativeTime(r.createdDate, lang)}</span></p>
                  {r.reason && <p dir="auto" className="zord-title mt-2 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-white/65">{r.reason}</p>}
                  {!possible && <p className="mt-2 text-[12px] text-amber-200/90">{L('لا تستطيع رتبتك منح هذا الطلب، أو لم تعد هذه الصلاحية متاحة.', 'Your rank cannot grant this, or this permission no longer exists.')}</p>}
                  <div className="mt-3 flex gap-2">
                    {possible && <button type="button" disabled={!!busy} onClick={() => answer(r, target, true)} className={strong}>{busy === r.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{L('اقبل', 'Approve')}</button>}
                    <button type="button" disabled={!!busy} onClick={() => answer(r, target, false)} className={quiet}><X size={14} />{L('ارفض', 'Reject')}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section>
        <label className="relative mb-3 block"><Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-white/50" />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label={L('ابحث في الحسابات', 'Search accounts')} placeholder={L('ابحث باسم أو بريد', 'Search a name or an email')} className={`${field} w-full ps-9`} /></label>
        {users.length ? <ul className={`${plate} divide-y divide-white/[0.07]`}>{users.map((u) => <Account key={u.id} user={u} me={me} busy={busy === u.id} onChange={change} />)}</ul>
          : <Empty>{L('لا حساب بهذا الاسم.', 'No account matches.')}</Empty>}
      </section>
    </div>
  );
}
