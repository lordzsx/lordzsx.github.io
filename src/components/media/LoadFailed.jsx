import { CloudOff, WifiOff } from 'lucide-react';
import AutoRetry from '@/components/AutoRetry';
import { useLang } from '@/lib/i18n';
import { useOnline } from '@/lib/online';

/** A whole page that could not load: says why, tries again by itself, offers the way back. */
export default function LoadFailed({ id, message, onRetry, onBack = null, backLabel = '', pending = false }) {
  const { t, dir } = useLang();
  const online = useOnline();
  const Icon = online ? CloudOff : WifiOff;
  return (
    <div role="alert" dir={dir} className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center">
      <Icon size={34} strokeWidth={1.6} className={online ? 'text-white/45' : 'text-amber-400'} />
      <p className="mt-4 max-w-[34ch] text-[15px] font-black leading-relaxed text-foreground">{online ? message : t('list.offline')}</p>
      {!online && <p className="mt-1.5 text-[13px] text-muted-foreground">{t('loadFailed.waits')}</p>}
      {/* Offline it only waits for the network, and the line above already says so. */}
      <div className={online ? 'mt-2' : 'hidden'}>
        <AutoRetry id={id} onRetry={onRetry} pending={pending} reason={t('autoRetry.reasonNetwork')} className="max-w-sm justify-center text-center" />
      </div>
      {onBack && <button type="button" onClick={onBack} className="mt-5 min-h-11 rounded-xl border border-white/[0.14] bg-white/[0.05] px-5 text-[13px] font-bold text-foreground transition-transform active:scale-[.97]">{backLabel || t('animeDetail.back')}</button>}
    </div>
  );
}
