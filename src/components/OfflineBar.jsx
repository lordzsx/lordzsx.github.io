import { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { useOnline } from '@/lib/online';
import { flushWorkReports } from '@/lib/workReports';

/** One line that says the connection is gone, and briefly that it came back. */
export default function OfflineBar() {
  const { t, lang, dir } = useLang();
  const online = useOnline();
  const wasOffline = useRef(false);
  const [back, setBack] = useState(false);

  useEffect(() => {
    if (!online) { wasOffline.current = true; setBack(false); return undefined; }
    flushWorkReports();
    if (!wasOffline.current) return undefined;
    wasOffline.current = false;
    setBack(true);
    const timer = setTimeout(() => setBack(false), 2600);
    return () => clearTimeout(timer);
  }, [online]);

  const en = lang === 'en';
  return (
    <div role="status" dir={dir} className="zord-offline pointer-events-none fixed inset-x-0 z-[90] flex justify-center px-3">
      {(!online || back) && (
        <p key={online ? 'on' : 'off'} className="zord-offline-note flex items-center gap-2 rounded-full border border-white/15 bg-[#1b1a1d] px-4 py-2 text-[12.5px] font-bold text-white shadow-[0_10px_30px_-10px_#000]">
          {online ? <Wifi size={15} className="shrink-0 text-emerald-400" /> : <WifiOff size={15} className="shrink-0 text-amber-400" />}
          {online ? (en ? 'Back online' : 'عاد الاتصال') : t('list.offline')}
        </p>
      )}
    </div>
  );
}
