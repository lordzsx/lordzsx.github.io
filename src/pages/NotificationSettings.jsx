import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, AlertTriangle, Trash2, ChevronDown, ChevronUp, Smartphone, Check } from 'lucide-react';
import {
  getConfig, saveConfig,
  requestPushPermission, getPushPermission,
  getErrorLog, testPush,
} from '@/lib/notificationService';
import { isEpisodesAlertsOn, setEpisodesAlertsOn } from '@/lib/episodeChecker';

function ToggleSwitch({ value, onChange }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`w-12 h-6 rounded-full transition-colors relative flex-shrink-0 ${value ? 'bg-primary/70' : 'bg-muted/50'}`}
    >
      <div className={`w-5 h-5 rounded-full bg-white shadow absolute top-0.5 transition-all ${value ? 'right-0.5' : 'left-0.5'}`} />
    </button>
  );
}

function SectionCard({ title, icon, color, children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl bg-card border border-border/50 p-5 mb-4"
    >
      <div className="flex items-center gap-2 mb-4">
        <span style={{ color }}>{icon}</span>
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
      </div>
      {children}
    </motion.div>
  );
}

export default function NotificationSettings() {
  const [cfg, setCfg] = useState(() => getConfig());
  const [epsAlerts, setEpsAlerts] = useState(() => isEpisodesAlertsOn());
  const [pushPerm, setPushPerm] = useState(() => getPushPermission());
  const [errors, setErrors] = useState(() => getErrorLog());
  const [showErrors, setShowErrors] = useState(false);
  const [tested, setTested] = useState(false);

  useEffect(() => { saveConfig(cfg); }, [cfg]);
  useEffect(() => { setPushPerm(getPushPermission()); }, []);

  const set = (key, value) => setCfg(prev => ({ ...prev, [key]: value }));

  const handleRequestPush = async () => {
    try {
      await requestPushPermission();
      setPushPerm('granted');
    } catch {
      setPushPerm(getPushPermission());
    }
  };

  const handleTest = async () => {
    await testPush();
    setTested(true);
    setTimeout(() => setTested(false), 2500);
  };

  return (
    <div className="p-4 lg:p-8 max-w-2xl pb-28 lg:pb-10" dir="rtl">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(123,47,190,0.2)' }}>
          <Bell size={20} style={{ color: '#7B2FBE' }} />
        </div>
        <div>
          <h2 className="text-lg font-bold text-foreground">الإشعارات</h2>
          <p className="text-xs text-muted-foreground">على هذا الجهاز فقط</p>
        </div>
      </div>

      {/* ── New Episode Alerts ── */}
      <SectionCard title="تنبيهات الحلقات الجديدة" icon={<Bell size={16} />} color="rgb(var(--neon-rgb))">
        <div className="flex items-center justify-between">
          <ToggleSwitch value={epsAlerts} onChange={v => { setEpsAlerts(v); setEpisodesAlertsOn(v); }} />
          <span className="text-xs font-bold text-foreground text-right">إشعار تلقائي عند صدور حلقة جديدة لأعمال قائمتك</span>
        </div>
        <p className="text-[10px] text-muted-foreground mt-3 leading-5">
          يعمل أثناء فتح التطبيق: يُطابَق جدول بث اليوم مع مكتبتك ويُرسَل إشعار للأعمال المتابَعة فقط. لا يُكرّر الإشعار لنفس الحلقة في نفس اليوم.
        </p>
      </SectionCard>

      {/* ── Push Notifications ── */}
      <SectionCard title="إشعارات الجهاز" icon={<Smartphone size={16} />} color="rgb(var(--neon-rgb))">
        <div className="flex items-center justify-between mb-3">
          <ToggleSwitch value={cfg.pushOn} onChange={v => set('pushOn', v)} />
          <span className="text-xs font-bold text-foreground">تفعيل إشعارات الجهاز</span>
        </div>

        <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/10 border border-border/20">
          <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
            pushPerm === 'granted' ? 'bg-green-500' :
            pushPerm === 'denied' ? 'bg-red-500' : 'bg-yellow-500'
          }`} />
          <p className="text-xs text-muted-foreground flex-1">
            {pushPerm === 'granted' ? 'الإذن ممنوح — ستصل الإشعارات فور إضافة حلقة/فصل جديد' :
             pushPerm === 'denied' ? 'تم رفض الإذن — يمكن تعديله من إعدادات المتصفح' :
             pushPerm === 'unsupported' ? 'متصفحك لا يدعم الإشعارات' :
             'لم يتم طلب الإذن بعد'}
          </p>
          {pushPerm === 'default' && (
            <button onClick={handleRequestPush} className="px-3 py-1.5 rounded-lg bg-primary text-black text-[10px] font-bold">
              تفعيل
            </button>
          )}
        </div>

        <button
          onClick={handleTest}
          disabled={pushPerm !== 'granted'}
          className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-border/40 text-[11px] font-bold text-muted-foreground disabled:opacity-40"
        >
          {tested ? <><Check size={13} className="text-neon" /> تم الإرسال</> : 'إرسال إشعار تجريبي'}
        </button>
      </SectionCard>

      {/* ── Error log ── */}
      {errors.length > 0 && (
        <div className="rounded-2xl border border-orange-500/25 p-4">
          <button onClick={() => setShowErrors(s => !s)} className="w-full flex items-center justify-between">
            {showErrors ? <ChevronUp size={14} className="text-orange-400" /> : <ChevronDown size={14} className="text-orange-400" />}
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} className="text-orange-400" />
              <span className="text-xs font-bold text-orange-400">سجل الأخطاء ({errors.length})</span>
            </div>
          </button>

          <AnimatePresence>
            {showErrors && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-3 space-y-2 max-h-52 overflow-y-auto">
                  {errors.map((e, i) => (
                    <div key={i} className="text-[10px] p-2 rounded-lg bg-orange-500/5 border border-orange-500/10">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-muted-foreground">{new Date(e.time).toLocaleString('ar')}</span>
                        <span className="text-orange-400 font-bold">{e.channel}</span>
                      </div>
                      <p className="text-red-300/70 font-mono">{e.error}</p>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => { localStorage.removeItem('zord_notif_errors'); setErrors([]); }}
                  className="flex items-center gap-1.5 mt-3 text-[10px] text-red-400 hover:text-red-300"
                >
                  <Trash2 size={11} /> مسح السجل
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}