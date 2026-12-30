import { useEffect, useState, useSyncExternalStore } from 'react';
import { BadgeCheck, Check, Copy, Download, ExternalLink, Link2, MonitorSmartphone, ShieldCheck, Smartphone } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import { Choice, softButton } from '@/components/settings/ui';
import { copyText } from '@/lib/clipboard';
import { useLang } from '@/lib/i18n';
import { APK_URL, SITE_URL, canInstall, installNow, isInstalled, platformOf, subscribeInstall } from '@/lib/installApp';
import { SELF_APK_SIZE, ZORD_APPS, sizeLabel } from '@/lib/zordApps';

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

const main = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[14px] font-black text-primary-foreground transition-transform active:scale-[0.98]';
const chip = 'shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-foreground/80';

/** Show the mirror when the official host cannot be reached. */
function swapToMirror(event) {
  const img = event.currentTarget;
  if (img.dataset.mirror) { img.src = img.dataset.mirror; img.dataset.mirror = ''; }
}

function Trust({ icon: Icon, label }) {
  return (
    <li className="flex flex-col items-center gap-1.5 rounded-xl border border-border/50 bg-white/[0.02] px-1.5 py-2.5 text-center">
      <Icon size={15} className="text-primary" aria-hidden />
      <span className="text-[10.5px] font-bold leading-tight text-muted-foreground">{label}</span>
    </li>
  );
}

function AppCard({ app, en, copied, started, onCopy, onStart }) {
  const name = app.name[en ? 'en' : 'ar'];
  const meta = [app.version, sizeLabel(app.size, en), `${en ? 'Android' : 'أندرويد'} ${app.android}`].join(' · ');
  return (
    <article className="rounded-2xl border border-border/60 bg-white/[0.03] p-3.5">
      <div className="flex items-start gap-3">
        <img loading="lazy" src={app.logo} data-mirror={app.logoMirror} onError={swapToMirror} alt=""
          loading="lazy" decoding="async" width={48} height={48}
          className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-white/10" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-[14px] font-black text-foreground">{name}</p>
            <span className={chip}>{app.version}</span>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{app.note[en ? 'en' : 'ar']}</p>
          <p className="mt-1.5 text-[11px] font-semibold text-muted-foreground/75">{meta}</p>
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <a href={app.apk} download onClick={() => onStart(app.id)} className={`${main} min-h-10 flex-1 text-[12.5px]`}>
          <Download size={15} />
          {started ? (en ? 'Download started' : 'بدأ التنزيل') : (en ? `Download ${name}` : `تحميل ${name}`)}
        </a>
        <a href={app.site} target="_blank" rel="noreferrer" aria-label={en ? `${name} site` : `موقع ${name}`}
          className={`${softButton} px-3`}><ExternalLink size={15} /></a>
        <button type="button" onClick={() => onCopy(app)} aria-label={en ? `Copy ${name} link` : `نسخ رابط ${name}`}
          className={`${softButton} px-3`}>{copied ? <Check size={15} /> : <Link2 size={15} />}</button>
      </div>

      <a href={app.apkMirror} download rel="noreferrer"
        className="mt-2.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-primary/90 hover:text-primary">
        {en ? 'Direct link (mirror)' : 'رابط بديل يعمل دائمًا'} <ExternalLink size={11} aria-hidden />
      </a>
    </article>
  );
}

/** How to have My Zord as an app on this device, or on another one. */
export default function InstallSheet({ open, onClose }) {
  const { lang } = useLang();
  const en = lang === 'en';
  const ready = useSyncExternalStore(subscribeInstall, canInstall);
  const [device, setDevice] = useState(() => platformOf(navigator.userAgent, navigator.maxTouchPoints));
  const [copied, setCopied] = useState(null);
  const [started, setStarted] = useState(null);

  useEffect(() => {
    if (!open) { setCopied(null); setStarted(null); }
  }, [open]);

  useEffect(() => {
    if (!started) return;
    const id = setTimeout(() => setStarted(null), 2600);
    return () => clearTimeout(id);
  }, [started]);

  const here = device === platformOf(navigator.userAgent, navigator.maxTouchPoints);
  const selfApk = new URL(APK_URL, location.origin).href;

  const copy = async (text, key) => setCopied((await copyText(text)) ? key : null);

  return (
    <BottomSheet open={open} onClose={onClose} title={en ? 'My Zord as an app' : 'My Zord كتطبيق'}>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-6">
        <div className="mb-4 flex items-start gap-3.5">
          <img src="/my-zord-logo-160.jpg" alt="" decoding="async" className="zord-logo-img h-14 w-14 shrink-0 rounded-2xl" />
          <div className="min-w-0">
            <p className="text-[14px] font-black text-foreground">
              {isInstalled()
                ? (en ? 'You are using the app right now' : 'أنت تستخدم التطبيق الآن')
                : (en ? 'Install My Zord on this device' : 'ثبّت My Zord على جهازك')}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              {isInstalled()
                ? (en ? 'Here is how to add it to another device too.' : 'وهذه طريقة إضافته إلى جهاز آخر أيضًا.')
                : (en ? 'The same account and list, in its own window with an icon on your home screen.' : 'حسابك وقائمتك نفسها، في نافذة مستقلة وبأيقونة على شاشتك.')}
            </p>
          </div>
        </div>

        <ul className="mb-5 grid grid-cols-3 gap-2">
          <Trust icon={ShieldCheck} label={en ? 'Signed builds' : 'نسخ موقّعة'} />
          <Trust icon={BadgeCheck} label={en ? 'No ads' : 'بدون إعلانات'} />
          <Trust icon={Smartphone} label={en ? 'Same account' : 'نفس حسابك'} />
        </ul>

        <Choice label={en ? 'Device' : 'الجهاز'} value={device} onChange={setDevice}
          options={[{ id: 'android', label: en ? 'Android' : 'أندرويد' }, { id: 'ios', label: en ? 'iPhone' : 'آيفون' }, { id: 'computer', label: en ? 'Computer' : 'كمبيوتر' }]} />

        <div className="mt-4 rounded-2xl border border-primary/25 bg-primary/[0.07] p-3.5">
          {device === 'android' ? (
            <>
              <a href={APK_URL} download="My-Zord.apk" onClick={() => setStarted('self')} className={`${main} min-h-[54px]`}>
                <Download size={19} />
                <span className="flex flex-col items-start leading-tight">
                  <span>{started === 'self' ? (en ? 'Download started' : 'بدأ التنزيل') : (en ? 'Download My Zord' : 'نزّل My Zord')}</span>
                  <span className="text-[11px] font-semibold opacity-80">APK · {sizeLabel(SELF_APK_SIZE, en)}</span>
                </span>
              </a>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {here && ready && !isInstalled() ? (
                  <button type="button" onClick={async () => { if (await installNow()) onClose(); }} className={`${softButton} min-h-10`}>
                    <MonitorSmartphone size={15} />{en ? 'Install from browser' : 'ثبّت من المتصفح'}
                  </button>
                ) : (
                  <a href={SITE_URL} target="_blank" rel="noreferrer" className={`${softButton} min-h-10`}>
                    <ExternalLink size={15} />{en ? 'Open the site' : 'افتح الموقع'}
                  </a>
                )}
                <button type="button" onClick={() => copy(selfApk, 'self')} className={`${softButton} min-h-10`}>
                  {copied === 'self' ? <Check size={15} /> : <Copy size={15} />}
                  {copied === 'self' ? (en ? 'Copied' : 'نُسخ') : (en ? 'Copy link' : 'نسخ الرابط')}
                </button>
              </div>
            </>
          ) : (
            <>
              {here && ready && !isInstalled() ? (
                <button type="button" onClick={async () => { if (await installNow()) onClose(); }} className={`${main} min-h-[54px]`}>
                  <MonitorSmartphone size={19} />{en ? 'Install now' : 'ثبّته الآن'}
                </button>
              ) : (
                <a href={SITE_URL} target="_blank" rel="noreferrer" className={`${main} min-h-[54px]`}>
                  <ExternalLink size={19} />{en ? 'Open My Zord' : 'افتح My Zord'}
                </a>
              )}
              <p className="mt-2.5 text-center text-[11.5px] leading-relaxed text-muted-foreground">
                {en ? 'Follow the steps below; no file download is needed.' : 'اتبع الخطوات أدناه؛ لا حاجة لتنزيل أي ملف.'}
              </p>
            </>
          )}
        </div>

        <ol className="mt-5 space-y-3">
          {STEPS[device][en ? 'en' : 'ar'].map((step, i) => (
            <li key={step} className="flex items-start gap-3 text-[13.5px] leading-relaxed text-foreground/85">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-black tabular-nums text-primary">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex items-center gap-3 rounded-2xl border border-border/60 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] text-muted-foreground">{en ? 'Or use it as a website' : 'أو استخدمه كموقع'}</p>
            <p dir="ltr" className="truncate text-sm font-bold text-foreground rtl:text-right">{SITE_URL.replace('https://', '')}</p>
          </div>
          <a href={SITE_URL} target="_blank" rel="noreferrer" className={`${softButton} px-3`} aria-label={en ? 'Open the site' : 'فتح الموقع'}>
            <ExternalLink size={15} />
          </a>
          <button type="button" onClick={() => copy(SITE_URL, 'site')} className={`${softButton} px-3`} aria-label={en ? 'Copy the site link' : 'نسخ رابط الموقع'}>
            {copied === 'site' ? <Check size={15} /> : <Copy size={15} />}
          </button>
        </div>

        <section className="mt-6 border-t border-border/60 pt-5">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h3 className="text-[13px] font-black text-foreground">{en ? 'More Zord apps' : 'تطبيقات Zord'}</h3>
            <span className="text-[11px] text-muted-foreground">{en ? 'Android · APK' : 'أندرويد · APK'}</span>
          </div>
          <div className="space-y-3">
            {ZORD_APPS.map((app) => (
              <AppCard key={app.id} app={app} en={en} started={started === app.id}
                copied={copied === app.id} onStart={setStarted} onCopy={(a) => copy(a.apk, a.id)} />
            ))}
          </div>
          <p className="mt-4 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden />
            {en
              ? 'Install only from these official links. Android may ask you to allow installs from your browser.'
              : 'ثبّت من هذه الروابط الرسمية فقط. قد يطلب أندرويد السماح بالتثبيت من متصفحك.'}
          </p>
        </section>

        <span className="sr-only" aria-live="polite">
          {copied ? (en ? 'Link copied' : 'تم نسخ الرابط') : ''}
        </span>
      </div>
    </BottomSheet>
  );
}
