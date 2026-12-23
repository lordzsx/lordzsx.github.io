import { useState } from 'react';
import { Check, ChevronDown, Copy, Info, ShieldCheck } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { copyText } from '@/lib/clipboard';
import { buildDiagnosticText } from '@/lib/errorMonitor';

/**
 * The one details/copy affordance used under every failure state.
 * The compact form is meant for a retry card; the full form for a page/player.
 */
export default function ErrorDetails({
  error = null,
  details = '',
  context = null,
  triage = null,
  reportId = '',
  compact = false,
  light = false,
  className = '',
}) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = buildDiagnosticText({ error, details, context, triage, reportId });

  const copy = async () => {
    const ok = await copyText(text);
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className={`inline-flex items-center gap-1 rounded-lg border font-bold active:scale-95 ${light ? 'border-black/10 bg-black/[0.04] text-black/55' : 'border-white/10 bg-white/[0.04] text-white/60'} ${compact ? 'h-6 px-2 text-[9.5px]' : 'h-7 px-2.5 text-[10.5px]'}`}
        >
          <Info size={compact ? 10 : 11} />
          {open ? t('errorDetails.hide') : t('errorDetails.show')}
          <ChevronDown size={compact ? 9 : 10} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <button
          type="button"
          onClick={copy}
          className={`inline-flex items-center gap-1 rounded-lg border font-bold active:scale-95 ${light ? 'border-black/10 bg-black/[0.04] text-black/55' : 'border-white/10 bg-white/[0.04] text-white/60'} ${compact ? 'h-6 px-2 text-[9.5px]' : 'h-7 px-2.5 text-[10.5px]'}`}
        >
          {copied ? <Check size={compact ? 10 : 11} className="text-emerald-400" /> : <Copy size={compact ? 10 : 11} />}
          {copied ? t('errorDetails.copied') : t('errorDetails.copy')}
        </button>
      </div>
      {open && (
        <div className="mt-1.5 w-full">
          <pre
            dir="ltr"
            className={`max-h-52 w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border p-2 text-[9px] leading-relaxed ${light ? 'border-black/10 bg-black/[0.05] text-black/65' : 'border-white/10 bg-black/35 text-white/55'}`}
          >
            {text || t('errorDetails.empty')}
          </pre>
          {triage?.agentLabel && (
            <p className={`mt-1 flex items-center gap-1 text-[9px] ${light ? 'text-black/40' : 'text-white/40'}`}>
              <ShieldCheck size={10} className="text-emerald-400/70" />
              {t('errorDetails.triage', { agent: triage.agentLabel[lang] || triage.agentLabel.ar || triage.agent })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
