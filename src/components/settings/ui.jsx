import { cloneElement, isValidElement } from 'react';
import { ChevronLeft } from 'lucide-react';

/** Titled card. Its direct children are separated by hairlines. */
export function Group({ title = '', note = '', children, className = '' }) {
  return (
    <section className={`mb-5 ${className}`}>
      {title && <h3 className="mb-2 px-1 text-[13px] font-bold text-muted-foreground">{title}</h3>}
      <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/70 bg-card">{children}</div>
      {note && <p className="mt-2 px-1 text-xs leading-relaxed text-muted-foreground">{note}</p>}
    </section>
  );
}

export function Toggle({ value, onChange, label }) {
  return (
    <button
      type="button" role="switch" aria-checked={!!value} aria-label={label} onClick={() => onChange(!value)}
      className={`relative flex h-7 w-12 items-center rounded-full p-0.5 transition-colors before:absolute before:-inset-2 before:content-[''] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${value ? 'justify-end bg-primary' : 'justify-start bg-white/15'}`}
    >
      <span className="h-6 w-6 rounded-full bg-white shadow-md" />
    </button>
  );
}

/** One setting. `id` is its label key, which search results use to jump to it. */
export function Row({ id, icon: Icon, label, sub, children, stack = false }) {
  return (
    <div id={id ? `setting-${id}` : undefined}
      className={`px-4 py-3.5 ${stack ? 'space-y-3' : 'flex min-h-[60px] items-center justify-between gap-4'}`}>
      <div className="flex min-w-0 items-center gap-3">
        {Icon && <Icon size={18} className="shrink-0 text-muted-foreground" aria-hidden />}
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">{label}</p>
          {sub && <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{sub}</p>}
        </div>
      </div>
      {/* A switch has no text of its own: it is announced by the row's label. */}
      <div className={stack ? '' : 'shrink-0'}>
        {isValidElement(children) && children.type === Toggle ? cloneElement(children, { label }) : children}
      </div>
    </div>
  );
}

/** Single choice. Three or fewer share one bar; more wrap as chips so nothing is cut off. */
export function Choice({ options, value, onChange, label }) {
  const bar = options.length <= 3;
  return (
    <div role="radiogroup" aria-label={label}
      className={bar ? 'grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-background p-1' : 'flex flex-wrap gap-2'}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)}
            className={`min-h-10 rounded-lg px-3 text-[13px] font-bold transition-colors ${on ? 'bg-primary text-primary-foreground' : `text-muted-foreground hover:text-foreground ${bar ? '' : 'bg-background'}`}`}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function SelectBox({ value, onChange, label, children }) {
  return (
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}
      className="h-10 max-w-[46vw] cursor-pointer rounded-xl border border-border bg-background px-3 text-[13px] font-bold text-foreground outline-none focus-visible:border-primary">
      {children}
    </select>
  );
}

export const softButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 text-[13px] font-bold text-foreground transition-colors hover:border-primary/50 active:scale-[0.98] disabled:opacity-40';

/** A full-width row that opens something. */
export function LinkRow({ icon: Icon, label, sub = '', value = null, onClick, tone = '', active = false, chevron = true, className = '', ...rest }) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'page' : undefined} {...rest}
      className={`flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-start transition-colors hover:bg-white/[0.04] active:bg-white/[0.07] ${active ? 'bg-primary/10' : ''} ${tone || 'text-foreground'} ${className}`}>
      {Icon && <Icon size={19} className={`shrink-0 ${active ? 'text-primary' : tone ? '' : 'text-muted-foreground'}`} aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{label}</span>
        {sub && <span className={`mt-0.5 block truncate text-xs ${tone ? 'opacity-75' : 'text-muted-foreground'}`}>{sub}</span>}
      </span>
      {value != null && <span className="flex max-w-[34%] shrink-0 items-center gap-2 truncate text-[13px] text-muted-foreground">{value}</span>}
      {chevron && <ChevronLeft size={16} className="shrink-0 text-muted-foreground/60 [[dir=ltr]_&]:rotate-180" aria-hidden />}
    </button>
  );
}
