// Small shared pieces of the admin page.
import { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { ZSpinner } from '@/components/LogoLoader';

/** Inline bilingual text: const L = useText(); L('عربي', 'English'). */
export function useText() {
  const { lang } = useLang();
  return (ar, en) => (lang === 'en' ? en : ar);
}

/** Arabic needs four forms: واحد، اثنان، 3-10، and 11 or more. */
export function counted(n, lang, ar, en) {
  if (lang === 'en') return `${n} ${n === 1 ? en[0] : en[1]}`;
  if (n === 1) return ar[0];
  if (n === 2) return ar[1];
  const last = n % 100;
  return `${n} ${last >= 3 && last <= 10 ? ar[2] : ar[3]}`;
}

export function useMedia(query) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatch(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return match;
}

export const plate = 'rounded-2xl border border-white/[0.09] bg-[#131013]';
export const field = 'h-11 min-w-0 rounded-xl border border-white/[0.12] bg-black/40 px-3 text-base text-white outline-none placeholder:text-white/45 focus:border-white/50 sm:text-[13px]';
export const quiet = 'inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-[12.5px] font-bold text-white/80 disabled:opacity-40';
export const strong = 'inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[rgb(var(--team))] px-4 text-[12.5px] font-black text-primary-foreground disabled:opacity-40';

export const Loading = () => <div className="flex justify-center py-16"><ZSpinner size={28} /></div>;

export function Failed({ onRetry }) {
  const L = useText();
  return (
    <div role="alert" className={`${plate} flex flex-col items-center gap-3 px-4 py-10 text-center`}>
      <AlertTriangle size={22} className="text-amber-300" />
      <p className="text-[13px] font-bold text-white/85">{L('تعذّر تحميل هذه البيانات. تحقق من الاتصال ثم أعد المحاولة.', 'This could not be loaded. Check the connection and try again.')}</p>
      <button type="button" onClick={onRetry} className={quiet}><RefreshCw size={14} />{L('أعد المحاولة', 'Try again')}</button>
    </div>
  );
}

export const Empty = ({ children }) => <p className={`${plate} px-4 py-8 text-center text-[13px] text-white/60`}>{children}</p>;

/** Load once, keep the old data on screen while reloading. */
export function useLoad(loader) {
  const [state, setState] = useState({ data: null, failed: false });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    loader().then((data) => live && setState({ data, failed: false }), () => live && setState((s) => ({ ...s, failed: true })));
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);
  return { ...state, reload: () => setTurn((n) => n + 1) };
}
