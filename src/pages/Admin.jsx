import { useState, useEffect } from 'react';
import { Shield, LayoutDashboard, Users, Inbox, ScrollText, Lock, Bug, Bot } from 'lucide-react';
import { canAccessAdmin } from '@/lib/auditLog';
import { base44 } from '@/api/base44Client';
import AdminOverview from '@/components/admin/AdminOverview';
import AdminUsers from '@/components/admin/AdminUsers';
import AdminRequests from '@/components/admin/AdminRequests';
import AdminAuditLog from '@/components/admin/AdminAuditLog';
import AdminErrors from '@/components/admin/AdminErrors';
import AgentTeam from '@/components/repair/AgentTeam';
import { currentManager } from '@/lib/siteAgents';
import { useLang } from '@/lib/i18n';

function adminTabs(t, manager) {
  return [
    { key: 'overview', label: t('admin.tab.overview'), icon: LayoutDashboard },
    { key: 'users', label: t('admin.tab.users'), icon: Users },
    { key: 'requests', label: t('admin.tab.requests'), icon: Inbox },
    { key: 'audit', label: t('admin.tab.audit'), icon: ScrollText },
    { key: 'errors', label: t('admin.tab.errors'), icon: Bug },
    ...(manager ? [{ key: 'agents', label: t('admin.tab.agents'), icon: Bot }] : []),
  ];
}

export default function Admin() {
  const { t, dir } = useLang();
  const [manager, setManager] = useState(false);
  const TABS = adminTabs(t, manager);
  const [tab, setTab] = useState('overview');
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(true);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    (async () => {
      const a = await canAccessAdmin();
      if (a) setManager(!!(await currentManager()));
      setAdmin(a); setChecking(false);
      if (a) {
        const r = await base44.entities.PermissionRequest.filter({ status: 'pending' }, '-created_date', 100).catch(() => []);
        setPending(r.length);
      }
    })();
  }, []);

  if (checking) return <div className="p-8 flex justify-center"><div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin" /></div>;

  if (!admin) return (
    <div className="p-8 flex flex-col items-center justify-center gap-3 min-h-[60vh]" dir={dir}>
      <Lock size={40} className="text-muted-foreground/30" />
      <p className="text-sm font-bold text-foreground">{t('admin.accessDenied')}</p>
      <p className="text-xs text-muted-foreground">{t('admin.adminsOnly')}</p>
    </div>
  );

  return (
    <div className="p-4 lg:p-6 pb-28 lg:pb-10" dir={dir}>
      <div className="flex items-center gap-2 mb-4">
        <Shield size={18} className="text-crimson" />
        <h2 className="text-lg font-black text-foreground">{t('admin.title')}</h2>
      </div>

      <div className="flex overflow-x-auto bg-[#1a1a1a] rounded-2xl p-1 border border-border/30 mb-4 gap-1">
        {TABS.map(tabItem => {
          const Icon = tabItem.icon;
          const active = tab === tabItem.key;
          return (
            <button
              key={tabItem.key}
              onClick={() => setTab(tabItem.key)}
              className={`relative flex-1 shrink-0 whitespace-nowrap px-2.5 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[11px] font-bold transition-all ${active ? 'text-black' : 'text-muted-foreground'}`}
              style={active ? { background: '#DC143C', boxShadow: '0 0 12px rgba(220,20,60,0.35)' } : {}}
            >
              <Icon size={12} />
              {tabItem.label}
              {tabItem.key === 'requests' && pending > 0 && (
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
      {tab === 'errors' && <AdminErrors />}
      {tab === 'agents' && manager && <AgentTeam className="h-[70dvh] overflow-hidden rounded-2xl border border-violet-400/20 bg-[#09080f] text-white" />}
    </div>
  );
}