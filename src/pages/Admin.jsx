import { useState, useEffect } from 'react';
import { Shield, LayoutDashboard, Users, Inbox, ScrollText, Lock } from 'lucide-react';
import { canAccessAdmin } from '@/lib/auditLog';
import { base44 } from '@/api/base44Client';
import AdminOverview from '@/components/admin/AdminOverview';
import AdminUsers from '@/components/admin/AdminUsers';
import AdminRequests from '@/components/admin/AdminRequests';
import AdminAuditLog from '@/components/admin/AdminAuditLog';

const TABS = [
  { key: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
  { key: 'users', label: 'المستخدمون', icon: Users },
  { key: 'requests', label: 'الطلبات', icon: Inbox },
  { key: 'audit', label: 'سجل التدقيق', icon: ScrollText },
];

export default function Admin() {
  const [tab, setTab] = useState('overview');
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(true);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    (async () => {
      const a = await canAccessAdmin();
      setAdmin(a); setChecking(false);
      if (a) {
        const r = await base44.entities.PermissionRequest.filter({ status: 'pending' }, '-created_date', 100).catch(() => []);
        setPending(r.length);
      }
    })();
  }, []);

  if (checking) return <div className="p-8 flex justify-center"><div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin" /></div>;

  if (!admin) return (
    <div className="p-8 flex flex-col items-center justify-center gap-3 min-h-[60vh]" dir="rtl">
      <Lock size={40} className="text-muted-foreground/30" />
      <p className="text-sm font-bold text-foreground">وصول مرفوض</p>
      <p className="text-xs text-muted-foreground">هذه الصفحة مخصصة للمشرفين فقط</p>
    </div>
  );

  return (
    <div className="p-4 lg:p-6 pb-28 lg:pb-10" dir="rtl">
      <div className="flex items-center gap-2 mb-4">
        <Shield size={18} className="text-crimson" />
        <h2 className="text-lg font-black text-foreground">لوحة الإدارة</h2>
      </div>

      <div className="flex bg-[#1a1a1a] rounded-2xl p-1 border border-border/30 mb-4 gap-1">
        {TABS.map(t => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[11px] font-bold transition-all ${active ? 'text-black' : 'text-muted-foreground'}`}
              style={active ? { background: '#DC143C', boxShadow: '0 0 12px rgba(220,20,60,0.35)' } : {}}
            >
              <Icon size={12} />
              {t.label}
              {t.key === 'requests' && pending > 0 && (
                <span className="absolute -top-1 -left-1 bg-red-500 text-white text-[8px] font-black rounded-full min-w-4 h-4 flex items-center justify-center px-1">{pending}</span>
              )}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && <AdminOverview />}
      {tab === 'users' && <AdminUsers />}
      {tab === 'requests' && <AdminRequests />}
      {tab === 'audit' && <AdminAuditLog />}
    </div>
  );
}