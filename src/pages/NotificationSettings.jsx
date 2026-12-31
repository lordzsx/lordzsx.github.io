import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlarmClock, AlertTriangle, Bell, CalendarDays, Check, ChevronDown, ListChecks, Moon, Smartphone, Trash2 } from 'lucide-react';
import PageHead from '@/components/PageHead';
import { NewsAlertChoices } from '@/components/news/NewsAlertsSheet';
import { saveNewsChoices } from '@/lib/newsNotifier';
import { Choice, Group, LinkRow, Row, Toggle, softButton } from '@/components/settings/ui';
import {
  getConfig, saveConfig,
  requestPushPermission, getPushPermission,
  getErrorLog, testPush,
} from '@/lib/notificationService';
import { isEpisodesAlertsOn, setEpisodesAlertsOn } from '@/lib/episodeChecker';
import { getNotifPrefs, saveNotifPrefs, LEAD_OPTIONS, toTimeInput, fromTimeInput, minutesAr } from '@/lib/notifPrefs';
import { scheduleAiringReminders, cancelAiringReminders } from '@/lib/airingReminders';
import { useLang } from '@/lib/i18n';
import { samsungBlocks } from '@/lib/webPush';

function leadTimeLabel(n, lang) {
  if (lang === 'en') {
    if (n === 60) return '1 hour';
    return `${n} min`;
  }
  return minutesAr(n);
}

export default function NotificationSettings() {
  const { t, dir, lang } = useLang();
  const navigate = useNavigate();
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
    if (['quietOn', 'quietStart', 'quietEnd', 'reminders', 'leadMinutes'].some((k) => k in patch)) saveNewsChoices();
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
      saveNewsChoices(); // registers this device for instant alerts now, not at the next launch
    } catch {
      setPushPerm(getPushPermission());
    }
  };

  const handleTest = async () => {
    await testPush();
    setTested(true);
    setTimeout(() => setTested(false), 2500);
  };

  // Shown as on only when alerts can really arrive: the browser has the last word.
  const pushOn = cfg.pushOn && pushPerm === 'granted';
  const state = { granted: 'bg-emerald-400', denied: 'bg-red-500' }[pushPerm] || 'bg-amber-400';
  const time = 'h-10 rounded-xl border border-border bg-background px-3 text-[13px] font-bold text-foreground outline-none focus-visible:border-primary';

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4 lg:pb-10 lg:pt-6" dir={dir}>
      <PageHead title={t('notifSettings.title')} note={t('notifSettings.subtitle')} />

      <Group title={t('notifSettings.push.title')}>
        <Row icon={Smartphone} label={t('notifSettings.push.toggle')}>
          <Toggle value={pushOn} onChange={(v) => { set('pushOn', v); if (v && pushPerm !== 'granted') handleRequestPush(); }} />
        </Row>
        <div className="flex min-h-[60px] items-center gap-3 px-4 py-3">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${state}`} aria-hidden />
          <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-muted-foreground">
            {samsungBlocks() ? t('library.chapters.instantSamsung') : t(`notifSettings.push.${['granted', 'denied', 'unsupported'].includes(pushPerm) ? pushPerm : 'default'}`)}
          </p>
          {pushPerm === 'default' && (
            <button type="button" onClick={handleRequestPush} className="min-h-10 shrink-0 rounded-xl bg-primary px-4 text-[13px] font-bold text-primary-foreground active:scale-[0.98]">
              {t('notifSettings.push.enable')}
            </button>
          )}
        </div>
        {pushPerm === 'granted' && (
          <div className="p-3">
            <button type="button" onClick={handleTest} className={`${softButton} w-full`}>
              {tested ? <><Check size={16} className="text-primary" />{t('notifSettings.push.sent')}</> : t('notifSettings.push.sendTest')}
            </button>
          </div>
        )}
      </Group>

      <Group title={t('notifSettings.newEpisodes.title')} note={t('notifSettings.newEpisodes.note')}>
        <Row icon={Bell} label={t('notifSettings.newEpisodes.toggle')}>
          <Toggle value={epsAlerts} onChange={(v) => { setEpsAlerts(v); setEpisodesAlertsOn(v); saveNewsChoices(); }} />
        </Row>
      </Group>

      <Group title={t('newsAlerts.title')} note={t('newsAlerts.note')}><NewsAlertChoices /></Group>

      <Group title={t('notifSettings.reminders.title')} note={t('notifSettings.reminders.note')}>
        <Row icon={AlarmClock} label={t('notifSettings.reminders.toggle')}>
          <Toggle value={prefs.reminders} onChange={(v) => setPref({ reminders: v })} />
        </Row>
        {prefs.reminders && (
          <div className="px-4 py-3.5">
            <Choice label={t('notifSettings.reminders.title')} value={prefs.leadMinutes} onChange={(m) => setPref({ leadMinutes: m })}
              options={LEAD_OPTIONS.map((m) => ({ id: m, label: t('notifSettings.reminders.before', { time: leadTimeLabel(m, lang) }) }))} />
          </div>
        )}
      </Group>

      <Group title={t('notifSettings.digest.title')} note={t('notifSettings.digest.note')}>
        <Row icon={CalendarDays} label={t('notifSettings.digest.toggle')}>
          <Toggle value={prefs.weeklyDigest} onChange={(v) => setPref({ weeklyDigest: v })} />
        </Row>
        <LinkRow icon={ListChecks} label={t('week.open')} data-route="/week" onClick={() => navigate('/week')} />
      </Group>

      <Group title={t('notifSettings.quiet.title')} note={t('notifSettings.quiet.note')}>
        <Row icon={Moon} label={t('notifSettings.quiet.toggle')}>
          <Toggle value={prefs.quietOn} onChange={(v) => setPref({ quietOn: v })} />
        </Row>
        {prefs.quietOn && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 text-[13px] font-bold text-muted-foreground">
            <label className="flex items-center gap-2.5">{t('notifSettings.quiet.from')}
              <input type="time" dir="ltr" value={toTimeInput(prefs.quietStart)} onChange={(e) => setPref({ quietStart: fromTimeInput(e.target.value) })} className={time} />
            </label>
            <label className="flex items-center gap-2.5">{t('notifSettings.quiet.to')}
              <input type="time" dir="ltr" value={toTimeInput(prefs.quietEnd)} onChange={(e) => setPref({ quietEnd: fromTimeInput(e.target.value) })} className={time} />
            </label>
          </div>
        )}
      </Group>

      {errors.length > 0 && (
        <Group>
          <button type="button" onClick={() => setShowErrors((s) => !s)} aria-expanded={showErrors} className="flex min-h-[60px] w-full items-center gap-3 px-4 text-start text-sm font-bold text-foreground">
            <AlertTriangle size={18} className="shrink-0 text-amber-400" aria-hidden />
            <span className="flex-1">{t('notifSettings.errors.title', { n: errors.length })}</span>
            <ChevronDown size={17} className={`text-muted-foreground transition-transform ${showErrors ? 'rotate-180' : ''}`} />
          </button>
          {showErrors && (
            <div className="max-h-64 divide-y divide-border/60 overflow-y-auto">
              {errors.map((e, i) => (
                <div key={i} className="px-4 py-3 text-xs">
                  <div className="flex items-center justify-between gap-3 text-muted-foreground">
                    <span>{new Date(e.time).toLocaleString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn')}</span>
                    <span className="font-bold">{e.channel}</span>
                  </div>
                  <p dir="auto" className="mt-1 break-words text-foreground/80">{e.error}</p>
                </div>
              ))}
            </div>
          )}
          {showErrors && (
            <button type="button" onClick={() => { localStorage.removeItem('zord_notif_errors'); setErrors([]); }}
              className="flex min-h-12 w-full items-center justify-center gap-2 text-[13px] font-bold text-red-400">
              <Trash2 size={15} />{t('notifSettings.errors.clear')}
            </button>
          )}
        </Group>
      )}
    </div>
  );
}
