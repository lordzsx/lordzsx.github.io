import { enterToSend } from '@/lib/enterToSend';
import { sheetTransition } from '@/lib/motion';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, Loader2, CheckCircle } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { PERMISSIONS, ROLES, permLabel, roleLabel } from '@/lib/adminPermissions';
import { useLang } from '../../lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

// User-facing "request a new permission" sheet. Submits a PermissionRequest
// record (status pending); admins are alerted via the Admin panel's pending
// badge. On Free tier, real push/email alerts are blocked by integration
// credits, so alerting is in-app (admin badge + polling) instead.
export default function PermissionRequestModal({ open, onClose }) {
  useBackClose(open, onClose);
  const { t, lang, dir } = useLang();
  const [requestedPermission, setRequestedPermission] = useState('');
  const [requestedRole, setRequestedRole] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!requestedPermission && !requestedRole) return;
    setSubmitting(true);
    try {
      let me = null;
      try { me = await base44.auth.me(); } catch {}
      await base44.entities.PermissionRequest.create({
        requesterEmail: me?.email || 'unknown',
        requestedPermission: requestedPermission || requestedRole,
        requestedRole: requestedRole || null,
        reason: reason || null,
        status: 'pending',
      });
      setDone(true);
      setTimeout(() => {
        onClose();
        setDone(false); setRequestedPermission(''); setRequestedRole(''); setReason('');
      }, 1800);
    } catch (e) {
      alert(t('permissionRequestModal.submitFailed', { err: e?.message || e }));
    }
    setSubmitting(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[70]"
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={sheetTransition}
            className="zord-sheet fixed bottom-0 inset-x-0 z-[71] bg-card border-t border-border/40 rounded-t-3xl p-5 pb-8 max-h-[90vh] overflow-y-auto"
            dir={dir}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-black text-foreground">{t('permissionRequestModal.title')}</h3>
              <button onClick={onClose} className="w-9 h-9 rounded-xl bg-muted/20 flex items-center justify-center">
                <X size={16} className="text-muted-foreground" />
              </button>
            </div>

            {done ? (
              <div className="py-10 text-center">
                <CheckCircle size={36} className="text-primary mx-auto mb-2" />
                <p className="text-sm font-bold text-primary">{t('permissionRequestModal.sentTitle')}</p>
                <p className="text-xs text-muted-foreground mt-1">{t('permissionRequestModal.sentSubtitle')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-bold text-foreground mb-2">{t('permissionRequestModal.requestedPermission')}</p>
                  <div className="flex flex-wrap gap-2">
                    {PERMISSIONS.map(p => (
                      <button
                        key={p.code}
                        onClick={() => setRequestedPermission(requestedPermission === p.code ? '' : p.code)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${requestedPermission === p.code ? 'bg-primary/15 text-primary border-primary/30' : 'bg-muted/20 text-muted-foreground border-border/30'}`}
                      >
                        {permLabel(p.code, lang)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold text-foreground mb-2">{t('permissionRequestModal.orRequestRole')}</p>
                  <div className="flex flex-wrap gap-2">
                    {ROLES.filter(r => !['user', 'owner'].includes(r.value)).map(r => (
                      <button
                        key={r.value}
                        onClick={() => setRequestedRole(requestedRole === r.value ? '' : r.value)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${requestedRole === r.value ? 'bg-crimson/15 text-crimson border-crimson/30' : 'bg-muted/20 text-muted-foreground border-border/30'}`}
                      >
                        {roleLabel(r.value, lang)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-bold text-foreground mb-2">{t('permissionRequestModal.reason')}</p>
                  <textarea
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    onKeyDown={enterToSend(() => { if (!submitting && (requestedPermission || requestedRole)) submit(); })}
                    enterKeyHint="send"
                    rows={3}
                    placeholder={t('permissionRequestModal.reasonPlaceholder')}
                    className="w-full bg-muted/20 border border-border/30 rounded-xl p-3 text-sm text-foreground outline-none resize-none"
                  />
                </div>

                <button
                  onClick={submit}
                  disabled={submitting || (!requestedPermission && !requestedRole)}
                  className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  {t('permissionRequestModal.sendRequest')}
                </button>
                <p className="text-[10px] text-muted-foreground text-center">
                  {t('permissionRequestModal.adminsNotified')}
                </p>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}