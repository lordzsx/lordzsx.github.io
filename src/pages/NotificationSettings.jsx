import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, AlertTriangle, Trash2, ChevronDown, ChevronUp, Smartphone, Check, AlarmClock, CalendarDays, Moon } from 'lucide-react';
import {
  getConfig, saveConfig,
  requestPushPermission, getPushPermission,
  getErrorLog, testPush,
} from '@/lib/notificationService';
import { isEpisodesAlertsOn, setEpisodesAlertsOn } from '@/lib/episodeChecker';
import { getNotifPrefs, saveNotifPrefs, LEAD_OPTIONS, toTimeInput, fromTimeInput, minutesAr } from '@/lib/notifPrefs';
import { scheduleAiringReminders, cancelAiringReminders } from '@/lib/airingReminders';
import { useLang } from '@/lib/i18n';

function ToggleSwitch({ value, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!value}
      aria-label={label}
      onClick={() => onChange(!value)}
      className={`before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] w-12 h-6 rounded-full transition-colors relative flex-shrink-0 ${value ? 'bg-primary/70' : 'bg-muted/50'}`}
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

function leadTimeLabel(n, lang) {
  if (lang === 'en') {
    if (n === 60) return '1 hour';
    return `${n} min`;
  }
  return minutesAr(n);
}

export default function NotificationSettings() {
  const { t, dir, lang } = useLang();
  const [cfg, setCfg] = useState(() => getConfig());
  const [epsAlerts, setEpsAlerts] = useState(() => isEpisodesAlertsOn());
  const [pushPerm, setPushPerm] = useState(() => getPushPermission());
  const [errors, setErrors] = useState(() => getErrorLog());
  const [showErrors, setShowErrors] = useState(false);
  const [tested, setTested] = useState(false);
  const [prefs, setPrefs] = useState(() => getNotifPrefs());

  const setPref = (patch) => {
    setPrefs(prev => ({ ...prev, ...patch }));
    saveNotifPrefs(patch);
    if ('reminders' in patch || 'leadMinutes' in patch) {
      if (patch.reminders === false) cancelAiringReminders();
      else scheduleAiringReminders();
    }
  };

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
    <div className="p-4 lg:p-8 max-w-2xl pb-28 lg:pb-10" dir={dir}>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(123,47,190,0.2)' }}>
          <Bell size={20} style={{ color: '#7B2FBE' }} />
        </div>
        <div>
          <h2 className="text-lg font-bold text-foreground">{t('notifSettings.title')}</h2>
          <p className="text-xs text-muted-foreground">{t('notifSettings.subtitle')}</p>
        </div>
      </div>

      {/* ── New Episode Alerts ── */}
      <SectionCard title={t('notifSettings.newEpisodes.title')} icon={<Bell size={16} />} color="rgb(var(--neon-rgb))">
        <div className="flex items-center justify-between">
          <ToggleSwitch label={t('notifSettings.newEpisodes.title')} value={epsAlerts} onChange={v => { setEpsAlerts(v); setEpisodesAlertsOn(v); }} />
          <span className="text-xs font-bold text-foreground text-right">{t('notifSettings.newEpisodes.toggle')}</span>
        </div>
        <p className="text-[10px] text-muted-foreground mt-3 leading-5">
          {t('notifSettings.newEpisodes.note')}
        </p>
      </SectionCard>

      {/* ── Push Notifications ── */}
      <SectionCard title={t('notifSettings.push.title')} icon={<Smartphone size={16} />} color="rgb(var(--neon-rgb))">
        <div className="flex items-center justify-between mb-3">
          <ToggleSwitch label={t('notifSettings.push.title')} value={cfg.pushOn} onChange={v => set('pushOn', v)} />
          <span className="text-xs font-bold text-foreground">{t('notifSettings.push.toggle')}</span>
        </div>

        <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/10 border border-border/20">
          <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
            pushPerm === 'granted' ? 'bg-green-500' :
            pushPerm === 'denied' ? 'bg-red-500' : 'bg-yellow-500'
          }`} />
          <p className="text-xs text-muted-foreground flex-1">
            {pushPerm === 'granted' ? t('notifSettings.push.granted') :
             pushPerm === 'denied' ? t('notifSettings.push.denied') :
             pushPerm === 'unsupported' ? t('notifSettings.push.unsupported') :
             t('notifSettings.push.default')}
          </p>
          {pushPerm === 'default' && (
            <button onClick={handleRequestPush} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[10px] font-bold">
              {t('notifSettings.push.enable')}
            </button>
          )}
        </div>

        <button
          onClick={handleTest}
          disabled={pushPerm !== 'granted'}
          className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-border/40 text-[11px] font-bold text-muted-foreground disabled:opacity-40"
        >
          {tested ? <><Check size={13} className="text-neon" /> {t('notifSettings.push.sent')}</> : t('notifSettings.push.sendTest')}
        </button>
      </SectionCard>

      {/* ── Pre-airing reminders ── */}
      <SectionCard title={t('notifSettings.reminders.title')} icon={<AlarmClock size={16} />} color="rgb(var(--neon-rgb))">
        <div className="flex items-center justify-between">
          <ToggleSwitch label={t('notifSettings.reminders.title')} value={prefs.reminders} onChange={v => setPref({ reminders: v })} />
          <span className="text-xs font-bold text-foreground text-right">{t('notifSettings.reminders.toggle')}</span>
        </div>
        {prefs.reminders && (
          <div className="flex flex-wrap gap-2 mt-3 justify-end">
            {LEAD_OPTIONS.map(m => (
              <button
                key={m}
                onClick={() => setPref({ leadMinutes: m })}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${prefs.leadMinutes === m ? 'bg-primary text-primary-foreground border-primary' : 'border-border/40 text-muted-foreground'}`}
              >
                {t('notifSettings.reminders.before', { time: leadTimeLabel(m, lang) })}
              </button>
            ))}
          </div>
        )}
        <p className="text-[10px] text-muted-foreground mt-3 leading-5">
          {t('notifSettings.reminders.note')}
        </p>
      </SectionCard>

      {/* ── Weekly digest ── */}
      <SectionCard title={t('notifSettings.digest.title')} icon={<CalendarDays size={16} />} color="rgb(var(--neon-rgb))">
        <div className="flex items-center justify-between">
          <ToggleSwitch label={t('notifSettings.digest.title')} value={prefs.weeklyDigest} onChange={v => setPref({ weeklyDigest: v })} />
          <span className="text-xs font-bold text-foreground text-right">{t('notifSettings.digest.toggle')}</span>
        </div>
        <p className="text-[10px] text-muted-foreground mt-3 leading-5">
          {t('notifSettings.digest.note')}
        </p>
      </SectionCard>

      {/* ── Quiet hours ── */}
      <SectionCard title={t('notifSettings.quiet.title')} icon={<Moon size={16} />} color="rgb(var(--neon-rgb))">
        <div className="flex items-center justify-between">
          <ToggleSwitch label={t('notifSettings.quiet.title')} value={prefs.quietOn} onChange={v => setPref({ quietOn: v })} />
          <span className="text-xs font-bold text-foreground text-right">{t('notifSettings.quiet.toggle')}</span>
        </div>
        {prefs.quietOn && (
          <div className="flex items-center justify-end gap-3 mt-3 text-[11px] text-muted-foreground">
            <label className="flex items-center gap-1.5">
              {t('notifSettings.quiet.from')}
              <input type="time" value={toTimeInput(prefs.quietStart)} onChange={e => setPref({ quietStart: fromTimeInput(e.target.value) })}
                className="bg-muted/20 border border-border/40 rounded-lg px-2 py-1 text-foreground" dir="ltr" />
            </label>
            <label className="flex items-center gap-1.5">
              {t('notifSettings.quiet.to')}
              <input type="time" value={toTimeInput(prefs.quietEnd)} onChange={e => setPref({ quietEnd: fromTimeInput(e.target.value) })}
                className="bg-muted/20 border border-border/40 rounded-lg px-2 py-1 text-foreground" dir="ltr" />
            </label>
          </div>
        )}
        <p className="text-[10px] text-muted-foreground mt-3 leading-5">
          {t('notifSettings.quiet.note')}
        </p>
      </SectionCard>

      {/* ── Error log ── */}
      {errors.length > 0 && (
        <div className="rounded-2xl border border-orange-500/25 p-4">
          <button onClick={() => setShowErrors(s => !s)} className="w-full flex items-center justify-between">
            {showErrors ? <ChevronUp size={14} className="text-orange-400" /> : <ChevronDown size={14} className="text-orange-400" />}
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} className="text-orange-400" />
              <span className="text-xs font-bold text-orange-400">{t('notifSettings.errors.title', { n: errors.length })}</span>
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
                        <span className="text-muted-foreground">{new Date(e.time).toLocaleString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn')}</span>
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
                  <Trash2 size={11} /> {t('notifSettings.errors.clear')}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}