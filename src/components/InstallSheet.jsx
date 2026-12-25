import { useEffect, useState, useSyncExternalStore } from 'react';
import { Check, Copy, Download, ExternalLink, MonitorSmartphone } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import { Choice, softButton } from '@/components/settings/ui';
import { copyText } from '@/lib/clipboard';
import { useLang } from '@/lib/i18n';
import { APK_URL, SITE_URL, canInstall, installNow, isInstalled, platformOf, subscribeInstall } from '@/lib/installApp';
import { ZORD_APPS } from '@/lib/zordApps';

const STEPS = {
  android: {
    ar: ['نزّل ملف التطبيق من الزر أعلاه.', 'افتحه من التنزيلات، واسمح لمتصفحك بتثبيت التطبيقات إن سألك هاتفك.', 'سجّل دخولك مرة واحدة. تحديثات الموقع تصل إلى التطبيق وحدها.'],
    en: ['Download the app file with the button above.', 'Open it from your downloads, and let your browser install apps if your phone asks.', 'Sign in once. Site updates reach the app by themselves.'],
  },
  ios: {
    ar: ['افتح الموقع في سفاري.', 'اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».', 'افتح My Zord من أيقونته، ويعمل بشاشة كاملة.'],
    en: ['Open the site in Safari.', 'Tap Share, then "Add to Home Screen".', 'Open My Zord from its icon. It runs full screen.'],
  },
  computer: {
    ar: ['في كروم أو إيدج: اضغط أيقونة التثبيت في نهاية شريط العنوان.', 'في سفاري على ماك: من قائمة «ملف» اختر «إضافة إلى Dock».', 'يفتح بعدها في نافذته الخاصة من سطح المكتب.'],
    en: ['In Chrome or Edge, press the install icon at the end of the address bar.', 'In Safari on a Mac, choose File, then "Add to Dock".', 'It then opens in its own window from your desktop.'],
  },
};

/** How to have My Zord as an app on this device, or on another one. */
export default function InstallSheet({ open, onClose }) {
  const { lang } = useLang();
  const en = lang === 'en';
  const ready = useSyncExternalStore(subscribeInstall, canInstall);
  const [device, setDevice] = useState(() => platformOf(navigator.userAgent, navigator.maxTouchPoints));
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!open) setCopied(false); }, [open]);
  const here = device === platformOf(navigator.userAgent, navigator.maxTouchPoints);
  const main = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-black text-primary-foreground active:scale-[0.98]';

  return (
    <BottomSheet open={open} onClose={onClose} title={en ? 'My Zord as an app' : 'My Zord كتطبيق'}>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-6">
        <div className="mb-5 flex items-center gap-4">
          <img src="/my-zord-logo-160.jpg" alt="" decoding="async" className="zord-logo-img h-14 w-14 shrink-0 rounded-2xl" />
          <p className="text-[13.5px] leading-relaxed text-muted-foreground">
            {isInstalled()
              ? (en ? 'You are using the app now. Here is how to add it to another device.' : 'أنت تستخدم التطبيق الآن. وهذه طريقة إضافته إلى جهاز آخر.')
              : (en ? 'The same account and list, in its own window with an icon on your device.' : 'حسابك وقائمتك نفسها، في نافذة مستقلة وبأيقونة على جهازك.')}
          </p>
        </div>

        <Choice label={en ? 'Device' : 'الجهاز'} value={device} onChange={setDevice}
          options={[{ id: 'android', label: en ? 'Android' : 'أندرويد' }, { id: 'ios', label: en ? 'iPhone' : 'آيفون' }, { id: 'computer', label: en ? 'Computer' : 'كمبيوتر' }]} />

        <div className="mt-4 space-y-2.5 empty:hidden">
          {device === 'android' && <a href={APK_URL} download="My-Zord.apk" className={main}><Download size={18} />{en ? 'Download the app (1 MB)' : 'نزّل التطبيق (1 ميجابايت)'}</a>}
          {here && ready && !isInstalled() && (
            <button type="button" onClick={async () => { if (await installNow()) onClose(); }} className={device === 'android' ? `${softButton} min-h-12 w-full` : main}>
              <MonitorSmartphone size={18} />{device === 'android' ? (en ? 'Or install from the browser' : 'أو ثبّته من المتصفح مباشرة') : (en ? 'Install now' : 'ثبّته الآن')}
            </button>
          )}
        </div>

        <ol className="mt-5 space-y-3.5">
          {STEPS[device][en ? 'en' : 'ar'].map((step, i) => (
            <li key={step} className="flex gap-3 text-[13.5px] leading-relaxed text-foreground/85">
              <span className="w-4 shrink-0 font-black text-primary">{i + 1}</span><span>{step}</span>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex items-center gap-3 border-t border-border/60 pt-4">
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] text-muted-foreground">{en ? 'Or open it as a website' : 'أو افتحه كموقع'}</p>
            <p dir="ltr" className="truncate text-sm font-bold text-foreground rtl:text-right">{SITE_URL.replace('https://', '')}</p>
          </div>
          <button type="button" onClick={async () => setCopied(await copyText(SITE_URL))} className={softButton}>
            {copied ? <Check size={15} /> : <Copy size={15} />}{copied ? (en ? 'Copied' : 'نُسخ') : (en ? 'Copy' : 'نسخ')}
          </button>
        </div>

        <div className="mt-6 border-t border-border/60 pt-5">
          <h3 className="mb-3 text-[13px] font-black text-foreground">{en ? 'More Zord apps' : 'تطبيقات Zord أخرى'}</h3>
          <div className="space-y-3">
            {ZORD_APPS.map((app) => (
              <div key={app.id} className="rounded-2xl border border-border/60 bg-white/[0.03] p-3.5">
                <div className="flex items-center gap-3">
                  <img src={app.logo} alt="" loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-black text-foreground">{app.name[en ? 'en' : 'ar']}</p>
                    <p className="text-[12px] leading-relaxed text-muted-foreground">{app.note[en ? 'en' : 'ar']}</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <a href={app.site} target="_blank" rel="noreferrer" className={`${softButton} w-full`}><ExternalLink size={15} />{en ? 'Open site' : 'فتح الموقع'}</a>
                  <a href={app.apk} target="_blank" rel="noreferrer" download className={`${softButton} w-full`}><Download size={15} />{en ? 'Download APK' : 'تحميل APK'}</a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
