import { useState, useEffect } from 'react';
import { Users, BookOpen, Eye, ScrollText, Inbox, Star } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useLang } from '../../lib/i18n';

// Admin analytics dashboard: aggregates platform activity from the existing
// entities (UserLibrary, WatchHistory, AuditLog, PermissionRequest, User) — no
// new tracking entity needed. Shows headline stats, daily library activity,
// and the most viewed/followed works.
export default function AdminOverview() {
  const { t, lang, dir } = useLang();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [users, lib, hist, audit, reqs] = await Promise.all([
          base44.entities.User.list('-created_date', 200).catch(() => []),
          base44.entities.UserLibrary.list('-created_date', 500).catch(() => []),
          base44.entities.WatchHistory.list('-created_date', 500).catch(() => []),
          base44.entities.AuditLog.list('-created_date', 200).catch(() => []),
          base44.entities.PermissionRequest.filter({ status: 'pending' }, '-created_date', 100).catch(() => []),
        ]);

        // Most viewed / followed works: count appearances in watch history + library
        const counts = {};
        const meta = {};
        for (const h of hist) {
          const k = String(h.malId);
          counts[k] = (counts[k] || 0) + 1;
          if (!meta[k]) meta[k] = { title: h.animeTitle, imageUrl: null };
        }
        for (const l of lib) {
          const k = String(l.malId);
          counts[k] = (counts[k] || 0) + 1;
          if (!meta[k] || !meta[k].title) meta[k] = { title: l.title, imageUrl: l.imageUrl };
        }
        const top = Object.entries(counts)
          .map(([id, c]) => ({ id, count: c, ...(meta[id] || {}) }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10);

        // Daily library activity over the last 14 days
        const dayMap = {};
        for (let i = 13; i >= 0; i--) {
          const d = new Date();
          d.setHours(0, 0, 0, 0);
          d.setDate(d.getDate() - i);
          dayMap[d.toISOString().slice(0, 10)] = {
            label: d.toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn', { day: 'numeric', month: 'short' }),
            count: 0,
          };
        }
        for (const l of lib) {
          const key = new Date(l.created_date).toISOString().slice(0, 10);
          if (dayMap[key]) dayMap[key].count++;
        }
        const days = Object.values(dayMap);

        setData({ users, lib, hist, audit, pending: reqs.length, top, days });
      } catch {
        setErr(true);
      }
    })();
  }, [lang]);

  if (!data && !err) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin" /></div>;
  if (err) return <p className="text-sm text-muted-foreground text-center py-10">{t('adminOverview.loadFailed')}</p>;

  const stats = [
    { icon: Users, label: t('adminOverview.users'), value: data.users.length, color: 'rgb(var(--neon-rgb))' },
    { icon: BookOpen, label: t('adminOverview.libraryTitles'), value: data.lib.length, color: '#DC143C' },
    { icon: Eye, label: t('adminOverview.watchHistory'), value: data.hist.length, color: '#0A3D62' },
    { icon: ScrollText, label: t('adminOverview.auditLogs'), value: data.audit.length, color: '#FFD700' },
    { icon: Inbox, label: t('adminOverview.pendingRequests'), value: data.pending, color: '#E63946' },
  ];

  return (
    <div className="space-y-5" dir={dir}>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
        {stats.map(s => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="rounded-2xl bg-card border border-border/40 p-3">
              <Icon size={16} style={{ color: s.color }} />
              <p className="text-2xl font-black text-foreground mt-1">{s.value}</p>
              <p className="text-[10px] text-muted-foreground">{s.label}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl bg-card border border-border/40 p-4">
        <p className="text-sm font-bold text-foreground mb-3">{t('adminOverview.dailyLibraryActivity')}</p>
        <div style={{ width: '100%', height: 200 }}>
          <ResponsiveContainer>
            <BarChart data={data.days}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="label" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10 }} />
              <Tooltip contentStyle={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, fontSize: 12 }} />
              <Bar dataKey="count" fill="#DC143C" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl bg-card border border-border/40 p-4">
        <p className="text-sm font-bold text-foreground mb-3">{t('adminOverview.mostViewedFollowed')}</p>
        {data.top.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('adminOverview.notEnoughData')}</p>
        ) : (
          <div className="space-y-2">
            {data.top.map((t, i) => (
              <div key={t.id} className="flex items-center gap-3">
                <span className="text-xs font-black text-muted-foreground w-5">{i + 1}</span>
                <div className="w-8 h-10 rounded-md overflow-hidden bg-muted/20 flex-shrink-0">
                  {t.imageUrl && <img decoding="async" src={t.imageUrl} alt="" className="w-full h-full object-cover" loading="lazy" />}
                </div>
                <p className="text-xs font-medium text-foreground flex-1 line-clamp-1">{t.title || t.id}</p>
                <span className="text-[10px] font-bold text-primary flex items-center gap-1">
                  <Star size={10} fill="currentColor" /> {t.count}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}