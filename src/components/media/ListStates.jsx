/**
 * Loading / empty / error building blocks shared by every list, so all three
 * states look like the content they replace.
 */
import { AlertCircle, Inbox } from 'lucide-react';
import { ROW_ITEM } from './HScrollRow';
import { useLang } from '@/lib/i18n';
import AutoRetry from '@/components/AutoRetry';
import ErrorDetails from '@/components/diagnostics/ErrorDetails';

export function RowSkeleton({ count = 6 }) {
  return (
    <div className="flex gap-3 overflow-hidden">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`${ROW_ITEM} aspect-[2/3] rounded-xl shimmer`} />
      ))}
    </div>
  );
}

export function GridSkeleton({ count = 12 }) {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="aspect-[2/3] rounded-xl shimmer" />
      ))}
    </div>
  );
}

export function ListEmpty({ message, actionLabel, onAction, icon: Icon = Inbox }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 gap-2 text-center rounded-xl border border-border/30 bg-white/[0.02]">
      <Icon size={20} className="text-muted-foreground/30" />
      <p className="text-[11px] text-muted-foreground/70">{message}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-0.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border border-primary/30 bg-primary/10 text-primary active:scale-95"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ListError({ message, onRetry, retryId }) {
  const { t } = useLang();
  return (
    <div className="flex items-start justify-between gap-3 px-3 py-2.5 rounded-xl border border-crimson/25 bg-crimson/[0.06]">
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <AlertCircle size={14} className="text-crimson shrink-0" />
          <p className="text-[11px] text-foreground/70">{message || t('list.loadFailed')}</p>
        </div>
        <ErrorDetails details={message} context={{ source: 'ListError', retryId }} compact className="mt-1.5" />
      </div>
      {onRetry && (
        <AutoRetry
          compact
          id={retryId || `list:${message || 'load-failed'}`}
          onRetry={onRetry}
          reason={t('autoRetry.reasonNetwork')}
          className="shrink-0 max-w-[46%]"
        />
      )}
    </div>
  );
}