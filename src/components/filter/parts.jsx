import { Check, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/**
 * Small pieces shared by the sections of the filter window. The layout is
 * right-to-left in both languages, so sentences sit in <bdi> to keep English
 * punctuation in its place.
 */
export function Group({ title, hint = '', children }) {
  return (
    <section role="group" aria-label={title}>
      <h4 className="mb-2.5 text-[13.5px] font-black text-foreground"><bdi>{title}</bdi></h4>
      {children}
      {hint && <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground"><bdi>{hint}</bdi></p>}
    </section>
  );
}

export function Pill({ on, disabled = false, onClick, children, ...rest }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} {...rest}
      className={`min-h-11 rounded-xl border px-3.5 text-[13px] font-bold transition active:scale-[.97] disabled:opacity-35 ${
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border/50 bg-muted/20 text-foreground/80 hover:border-border'}`}>
      {children}
    </button>
  );
}

/** One choice with a picture and a plain explanation under its name. */
export function Choice({ on, disabled = false, onClick, emoji = '', label, hint = '', ...rest }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} {...rest}
      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 py-2 text-start transition active:scale-[.98] disabled:opacity-35 ${
        on ? 'border-primary bg-primary/15' : 'border-border/50 bg-muted/20 hover:border-border'}`}>
      {emoji && <span className="w-7 flex-shrink-0 text-center text-xl leading-none" aria-hidden="true">{emoji}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-black text-foreground"><bdi>{label}</bdi></span>
        {hint && <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground"><bdi>{hint}</bdi></span>}
      </span>
      <span aria-hidden="true" className={`grid h-6 w-6 flex-shrink-0 place-items-center rounded-full border-2 ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
        {on && <Check size={13} strokeWidth={3.5} />}
      </span>
    </button>
  );
}

export const ChoiceList = ({ children }) => <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{children}</div>;

export function YearSelect({ label, value, empty, onChange, years, disabled = false }) {
  return (
    <label className="min-w-0 flex-1">
      <span className="mb-1 block text-[12px] font-bold text-muted-foreground">{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-border/50 bg-muted/30 px-3 text-sm font-bold tabular-nums text-foreground outline-none focus-visible:border-primary disabled:opacity-40">
        <option value="">{empty}</option>
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    </label>
  );
}

/** What is chosen so far, on one line; a tap takes a choice back. */
export function Chips({ list, onPick }) {
  const { t } = useLang();
  if (!list.length) return null;
  return (
    <div className="flex w-full items-center gap-1.5 overflow-x-auto scrollbar-hide" data-testid="filter-chips">
      <span className="flex-shrink-0 text-[12px] font-bold text-muted-foreground"><bdi>{t('filter.youChose')}</bdi></span>
      {list.map(({ key, label, tone, off }) => (
        <button key={key} type="button" onClick={() => onPick(off())} aria-label={t('filter.removeOne', { label })}
          className={`flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-bold transition active:scale-[.97] ${
            tone === 'off' ? 'border-destructive/35 bg-destructive/10 text-destructive' : 'border-primary/30 bg-primary/10 text-primary'}`}>
          <span dir="auto">{label}</span><X size={12} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
