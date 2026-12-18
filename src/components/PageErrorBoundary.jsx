import { Component } from 'react';
import { AlertTriangle, RotateCcw, Copy, Check } from 'lucide-react';
import { getLang, dirFor, STRINGS } from '../lib/i18n';

// Class component: can't use the useLang() hook, so this reads the
// current language directly (same STRINGS dictionary, same fallback rule).
function t(key) {
  const dict = STRINGS[getLang()] || STRINGS.ar;
  return dict[key] ?? STRINGS.ar[key] ?? key;
}

/**
 * PageErrorBoundary — keeps the app shell alive when a single page throws.
 * Instead of a white screen (which makes a page look like it "won't open"),
 * the user gets a safe error state with a retry. Resets automatically whenever
 * the route changes.
 *
 * The actual error and component stack are kept (not just a flag) and shown
 * behind a "التفاصيل" toggle, with a copy button -- a report that only ever
 * said "something went wrong" could never be chased down; this one can.
 */
export default class PageErrorBoundary extends Component {
  state = { hasError: false, error: null, info: null, showDetails: false, copied: false };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    this.setState({ info });
    // eslint-disable-next-line no-console
    console.error('[PageErrorBoundary]', error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, error: null, info: null, showDetails: false, copied: false });
    }
  }

  detailsText() {
    const { error, info } = this.state;
    const message = error?.message || String(error || '');
    const stack = error?.stack || '';
    const componentStack = info?.componentStack || '';
    return [message, stack, componentStack].filter(Boolean).join('\n\n');
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const { showDetails, copied } = this.state;
    return (
      <div dir={dirFor(getLang())} className="min-h-[55vh] flex flex-col items-center justify-center gap-4 px-6 text-center">
        <AlertTriangle size={40} className="text-orange-400/70" />
        <p className="text-sm font-bold text-foreground">{t('pageErrorBoundary.title')}</p>
        <p className="text-xs text-muted-foreground leading-relaxed">{t('pageErrorBoundary.message')}</p>
        <div className="flex gap-2">
          <button
            onClick={() => this.setState({ hasError: false, error: null, info: null, showDetails: false, copied: false })}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-black text-xs font-bold active:scale-95"
          >
            <RotateCcw size={13} /> {t('pageErrorBoundary.retry')}
          </button>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl border border-border/40 text-xs font-bold text-muted-foreground"
          >
            {t('pageErrorBoundary.reload')}
          </button>
        </div>
        <button
          onClick={() => this.setState((s) => ({ showDetails: !s.showDetails }))}
          className="text-[10px] text-muted-foreground/70 underline underline-offset-2"
        >
          {showDetails ? t('pageErrorBoundary.hideDetails') : t('pageErrorBoundary.details')}
        </button>
        {showDetails && (
          <div className="w-full max-w-sm text-right">
            <pre dir="ltr" className="w-full max-h-40 overflow-auto text-[9px] leading-relaxed text-muted-foreground/80 bg-black/20 rounded-lg p-2 whitespace-pre-wrap break-words">
              {this.detailsText() || t('pageErrorBoundary.noDetails')}
            </pre>
            <button
              onClick={async () => {
                try { await navigator.clipboard.writeText(this.detailsText()); this.setState({ copied: true }); setTimeout(() => this.setState({ copied: false }), 1500); } catch { /* ignore */ }
              }}
              className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground/80"
            >
              {copied ? <Check size={11} /> : <Copy size={11} />} {copied ? t('pageErrorBoundary.copied') : t('pageErrorBoundary.copyDetails')}
            </button>
          </div>
        )}
      </div>
    );
  }
}