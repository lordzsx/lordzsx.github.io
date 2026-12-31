/** One of a few, side by side. */
export function Choice({ title, note = '', value, onChange, options }) {
  return <div className="py-3"><p className="text-[14.5px] font-bold">{title}</p>{note && <p className="text-[12.5px] text-muted-foreground">{note}</p>}<div role="radiogroup" aria-label={title} className="mt-2 flex rounded-xl bg-ink/[0.07] p-1">{options.map(([id, text]) => <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className={`h-10 flex-1 rounded-lg text-[13px] font-black ${value === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{text}</button>)}</div></div>;
}
