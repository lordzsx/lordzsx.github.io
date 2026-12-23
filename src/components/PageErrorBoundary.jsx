import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';
import { getLang, dirFor, STRINGS } from '../lib/i18n';
import AutoRetry from './AutoRetry';
import ErrorDetails from './diagnostics/ErrorDetails';
import { reportError } from '../lib/errorMonitor';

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
  state = { hasError: false, error: null, info: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    this.setState({ info });
    console.error('[PageErrorBoundary]', error, info?.componentStack);
    reportError({
      error,
      componentStack: info?.componentStack,
      source: 'PageErrorBoundary',
      severity: 'fatal',
      notify: false,
      context: { route: window.location.pathname + window.location.search },
    }).catch(() => {});
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, error: null, info: null });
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
    return (
      <div dir={dirFor(getLang())} className="min-h-[55vh] flex flex-col items-center justify-center gap-4 px-6 text-center">
        <AlertTriangle size={40} className="text-orange-400/70" />
        <p className="text-sm font-bold text-foreground">{t('pageErrorBoundary.title')}</p>
        <p className="text-xs text-muted-foreground leading-relaxed">{t('pageErrorBoundary.message')}</p>
        <div className="flex gap-2">
          <AutoRetry
            id="page-error-boundary"
            onRetry={() => this.setState({ hasError: false, error: null, info: null })}
            reason={t('autoRetry.reasonGeneric')}
            maxAttempts={2}
            className="items-center text-center max-w-sm"
          />
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl border border-border/40 text-xs font-bold text-muted-foreground"
          >
            {t('pageErrorBoundary.reload')}
          </button>
        </div>
        <ErrorDetails
          error={this.state.error}
          details={this.detailsText()}
          context={{ source: 'PageErrorBoundary', componentStack: this.state.info?.componentStack }}
          className="w-full max-w-sm"
        />
      </div>
    );
  }
}