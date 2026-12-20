import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { ScrollText, Search } from 'lucide-react';
import { useLang } from '../../lib/i18n';

// Activated audit log viewer. Read-only by design — the AuditLog entity is
// RLS-locked so no one can update or delete records. Admins can search and
// filter by severity / result to review who did what, when, and whether it
// succeeded.
export default function AdminAuditLog() {
  const { t, lang, dir } = useLang();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [sev, setSev] = useState('');
  const [res, setRes] = useState('');

  useEffect(() => {
    (async () => {
      const all = await base44.entities.AuditLog.list('-created_date', 200).catch(() => []);
      setLogs(all); setLoading(false);
    })();
  }, []);

  const filtered = logs.filter(l => {
    if (sev && l.severity !== sev) return false;
    if (res && l.result !== res) return false;
    if (q) {
      const hay = (l.action + ' ' + l.actorEmail + ' ' + (l.targetLabel || '') + ' ' + (l.changes || '')).toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  const sevColor = { info: 'text-muted-foreground', warning: 'text-yellow-400', critical: 'text-red-400' };

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div dir={dir}>
      <div className="flex gap-2 mb-3">
        <div className="flex-1 flex items-center gap-2 bg-muted/20 rounded-xl px-3 h-9 border border-border/30">
          <Search size={13} className="text-muted-foreground/50" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('adminAuditLog.searchPlaceholder')} className="flex-1 bg-transparent text-xs text-foreground outline-none" />
        </div>
        <select value={sev} onChange={e => setSev(e.target.value)} className="bg-muted/20 border border-border/30 rounded-xl px-2 h-9 text-xs text-foreground outline-none">
          <option value="">{t('adminAuditLog.severity')}</option>
          <option value="info">info</option>
          <option value="warning">warning</option>
          <option value="critical">critical</option>
        </select>
        <select value={res} onChange={e => setRes(e.target.value)} className="bg-muted/20 border border-border/30 rounded-xl px-2 h-9 text-xs text-foreground outline-none">
          <option value="">{t('adminAuditLog.status')}</option>
          <option value="success">{t('adminAuditLog.success')}</option>
          <option value="failure">{t('adminAuditLog.failure')}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-10">{t('adminAuditLog.noLogs')}</p>
      ) : (
        <div className="space-y-2">
          {filtered.map(l => (
            <div key={l.id} className="rounded-xl bg-card border border-border/30 p-3">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${sevColor[l.severity] || 'text-muted-foreground'}`}>{l.severity || 'info'}</span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-muted/30 text-foreground/80">{l.action}</span>
                <span className={`text-[9px] font-bold ${l.result === 'success' ? 'text-primary' : 'text-red-400'}`}>{l.result === 'success' ? t('adminAuditLog.success') : t('adminAuditLog.failure')}</span>
                <span className="text-[10px] text-muted-foreground/60 mr-auto" dir="ltr">{new Date(l.created_date).toLocaleString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn')}</span>
              </div>
              <p className="text-xs text-foreground/90">
                <span className="font-bold">{l.actorEmail}</span>{l.actorRole ? ` (${l.actorRole})` : ''}
              </p>
              {l.changes && <p className="text-[11px] text-muted-foreground mt-0.5">{l.changes}</p>}
              {l.targetLabel && <p className="text-[10px] text-muted-foreground/70 mt-0.5">{t('adminAuditLog.affectedTarget', { label: l.targetLabel })}</p>}
            </div>
          ))}
        </div>
      )}
      <p className="text-[10px] text-muted-foreground/50 text-center mt-4 flex items-center justify-center gap-1">
        <ScrollText size={11} /> {t('adminAuditLog.footerNote')}
      </p>
    </div>
  );
}