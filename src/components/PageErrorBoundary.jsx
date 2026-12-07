import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/**
 * PageErrorBoundary — keeps the app shell alive when a single page throws.
 * Instead of a white screen (which makes a page look like it "won't open"),
 * the user gets a safe error state with a retry. Resets automatically whenever
 * the route changes.
 */
export default class PageErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div dir="rtl" className="min-h-[55vh] flex flex-col items-center justify-center gap-4 px-6 text-center">
        <AlertTriangle size={40} className="text-orange-400/70" />
        <p className="text-sm font-bold text-foreground">تعذّر عرض هذه الصفحة</p>
        <p className="text-xs text-muted-foreground leading-relaxed">حدث خطأ غير متوقع أثناء العرض. حاول مرة أخرى.</p>
        <div className="flex gap-2">
          <button
            onClick={() => this.setState({ hasError: false })}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-black text-xs font-bold active:scale-95"
          >
            <RotateCcw size={13} /> إعادة المحاولة
          </button>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl border border-border/40 text-xs font-bold text-muted-foreground"
          >
            إعادة التحميل
          </button>
        </div>
      </div>
    );
  }
}