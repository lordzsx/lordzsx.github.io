import { Component, useEffect } from 'react';
import { AlertTriangle, Loader2, RotateCcw, X } from 'lucide-react';
import { getLang, dirFor, STRINGS, useLang } from '../lib/i18n';
import ErrorDetails from './diagnostics/ErrorDetails';
import { reportError } from '../lib/errorMonitor';

const tx = (key) => {
  const dict = STRINGS[getLang()] || STRINGS.ar;
  return dict[key] ?? STRINGS.ar[key] ?? key;
};

/** A closeable loading screen for lazy overlays. Never a dead black screen. */
export function OverlayLoading({ onClose, label }) {
  const { t, dir } = useLang();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[210] flex flex-col bg-black" dir={dir} role="dialog" aria-modal="true">
      <div className="flex items-center gap-2 px-3 py-2.5 bg-[#0d0d0f]/95 border-b border-white/[0.07] flex-shrink-0"
        style={{ paddingTop: 'var(--safe-top)' }}>
        <button onClick={onClose} aria-label={t('overlay.close')}
          className="w-10 h-10 rounded-full bg-white/15 border border-white/15 flex items-center justify-center text-white flex-shrink-0 active:scale-95">
          <X size={19} />
        </button>
        <p className="text-white/70 text-xs font-bold">{label || t('overlay.loading')}</p>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-white/55">
        <Loader2 size={26} className="animate-spin text-primary" />
        <p className="text-xs">{label || t('overlay.loading')}</p>
      </div>
    </div>
  );
}

/**
 * Keeps a failed lazy player/reader from turning the whole app into a black
 * screen. The overlay always offers a visible close button and a retry/reload.
 */
export default class OverlayBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('[OverlayBoundary]', error, info?.componentStack);
    reportError({
      error,
      componentStack: info?.componentStack,
      source: 'OverlayBoundary',
      severity: 'fatal',
      notify: false,
      context: { route: window.location.pathname + window.location.search },
    }).catch(() => {});
  }

  componentDidMount() {
    this.onKey = (e) => {
      if (e.key !== 'Escape') return;
      // The player deliberately locks Escape until its bottom exit button is
      // used; this outer boundary must not close it from underneath.
      if (document.querySelector('[data-zord-player-locked="true"]')) return;
      this.props.onClose?.();
    };
    window.addEventListener('keydown', this.onKey);
  }

  componentWillUnmount() {
    window.removeEventListener('keydown', this.onKey);
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { onClose } = this.props;
    return (
      <div className="fixed inset-0 z-[210] flex flex-col bg-black" dir={dirFor(getLang())} role="dialog" aria-modal="true">
        <div className="flex items-center gap-2 px-3 py-2.5 bg-[#0d0d0f]/95 border-b border-white/[0.07] flex-shrink-0"
          style={{ paddingTop: 'var(--safe-top)' }}>
          <button onClick={onClose} aria-label={tx('overlay.close')}
            className="w-10 h-10 rounded-full bg-white/15 border border-white/15 flex items-center justify-center text-white flex-shrink-0 active:scale-95">
            <X size={19} />
          </button>
          <p className="text-white text-xs font-bold">{tx('overlay.errorTitle')}</p>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
          <AlertTriangle size={30} className="text-amber-400" />
          <p className="text-sm font-bold text-white">{tx('overlay.errorTitle')}</p>
          <p className="text-[11px] leading-relaxed text-white/50 max-w-sm">{tx('overlay.errorMessage')}</p>
          <div className="flex flex-wrap justify-center gap-2 mt-2">
            <button onClick={() => this.setState({ error: null })}
              className="h-10 px-4 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-bold flex items-center gap-1.5">
              <RotateCcw size={13} /> {tx('overlay.retry')}
            </button>
            <button onClick={() => window.location.reload()}
              className="h-10 px-4 rounded-xl text-primary-foreground text-xs font-black" style={{ background: 'rgb(var(--neon-rgb))' }}>
              {tx('overlay.reload')}
            </button>
          </div>
          <ErrorDetails
            error={this.state.error}
            details={this.state.error?.message || String(this.state.error || '')}
            context={{ source: 'OverlayBoundary' }}
            className="mt-2 max-w-sm"
          />
        </div>
      </div>
    );
  }
}
