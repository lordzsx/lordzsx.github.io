import { swipeAway } from '@/lib/swipeAway';
import { useEffect, useState } from 'react';
import { AlertTriangle, WifiOff, Wrench, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { subscribeErrorEvents } from '@/lib/errorMonitor';
import ErrorDetails from './ErrorDetails';
import { isOnline } from '@/lib/online';

/**
 * Last-resort surface for failures no component caught (window errors and
 * unhandled rejections). It always offers the full diagnostic and a copy
 * action, including when the cause is only a lost connection.
 */
export default function GlobalErrorToast() {
  const { t, dir, lang } = useLang();
  const [incident, setIncident] = useState(null);

  useEffect(() => subscribeErrorEvents((detail) => {
    // The connection line already says it when the network is gone.
    if (!detail || (detail.classification?.category === 'network' && !isOnline())) return;
    setIncident(detail);
  }), []);

  useEffect(() => {
    if (!incident) return undefined;
    const timer = setTimeout(() => setIncident(null), 20000);
    return () => clearTimeout(timer);
  }, [incident]);

  if (!incident) return null;
  const network = incident.classification?.category === 'network';
  return (
    <div className="fixed inset-x-0 bottom-20 z-[95] flex justify-center px-3 sm:bottom-6" dir={dir}>
      <div {...swipeAway(() => setIncident(null))} className="w-full max-w-md rounded-2xl border border-crimson/35 bg-[#160b10]/95 p-3 shadow-2xl backdrop-blur-xl">
        <div className="flex items-start gap-2">
          {network
            ? <WifiOff size={18} className="mt-0.5 shrink-0 text-amber-400" />
            : <AlertTriangle size={18} className="mt-0.5 shrink-0 text-crimson" />}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-white">
              {network ? t('errorDetails.networkTitle') : t('errorDetails.incidentTitle')}
            </p>
            <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-relaxed text-white/55">
              {network ? t('errorDetails.networkBody') : (incident.message || t('errorDetails.incidentBody'))}
            </p>
            <ErrorDetails
              details={incident.message}
              context={incident.context}
              triage={incident.triage}
              reportId={incident.fingerprint}
              compact
              className="mt-2"
            />
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('zord-open-repair', { detail: { issue: incident.message } }));
                setIncident(null);
              }}
              className="mt-2 inline-flex h-7 items-center gap-1 rounded-lg border border-violet-400/30 bg-violet-500/10 px-2 text-[9.5px] font-black text-violet-200 active:scale-95"
            >
              <Wrench size={10} /> {lang === 'en' ? 'Repair now' : 'إصلاح فوري'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setIncident(null)}
            aria-label={t('errorDetails.close')}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/60"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
