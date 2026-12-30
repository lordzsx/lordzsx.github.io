import { useState } from 'react';
import { Check } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import { useLang } from '@/lib/i18n';
import { getNotifPrefs, saveNotifPrefs, NEWS_MODES } from '@/lib/notifPrefs';
import { getPushPermission, requestPushPermission } from '@/lib/notificationService';
import { saveNewsChoices } from '@/lib/newsNotifier';

/** The four choices for news alerts. Saved the moment one is pressed. */
export function NewsAlertChoices() {
  const { t } = useLang();
  const [mode, setMode] = useState(() => getNotifPrefs().newsMode);
  const choose = (value) => { setMode(value); saveNotifPrefs({ newsMode: value }); saveNewsChoices(); };
  return (
    <div role="radiogroup" aria-label={t('newsAlerts.title')} className="divide-y divide-border/60">
      {NEWS_MODES.map((value) => (
        <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => choose(value)}
          className="flex min-h-[58px] w-full items-center gap-3 px-4 py-2.5 text-start">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-foreground">{t(`newsAlerts.${value}`)}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{t(`newsAlerts.${value}.note`)}</span>
          </span>
          <Check size={19} className={mode === value ? 'text-primary' : 'invisible'} aria-hidden />
        </button>
      ))}
    </div>
  );
}

export default function NewsAlertsSheet({ open, onClose }) {
  const { t } = useLang();
  const [permission, setPermission] = useState(getPushPermission);
  const allow = async () => {
    await requestPushPermission().catch(() => {});
    setPermission(getPushPermission());
    saveNewsChoices();
  };
  return (
    <BottomSheet open={open} onClose={onClose} title={t('newsAlerts.title')}>
      <div className="overflow-y-auto pb-5">
        {permission !== 'granted' && (
          <div className="mx-4 mb-2 rounded-2xl border border-border bg-background p-4">
            <p className="text-[13px] leading-relaxed text-muted-foreground">{t(`newsAlerts.permission.${permission === 'default' ? 'ask' : permission}`)}</p>
            {permission === 'default' && (
              <button type="button" onClick={allow} className="mt-3 min-h-11 w-full rounded-xl bg-primary text-sm font-bold text-primary-foreground">{t('newsAlerts.allow')}</button>
            )}
          </div>
        )}
        <NewsAlertChoices />
      </div>
    </BottomSheet>
  );
}
