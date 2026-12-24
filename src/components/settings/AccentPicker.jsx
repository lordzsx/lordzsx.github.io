import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Pipette, Plus } from 'lucide-react';
import { ACCENTS, accentHex, paintAccent, setAppearance, setCustomAccent } from '@/lib/appearance';
import { accentFromHex, contrast, hexToHsv, hsvToHex, normalizeHex, readableAccent } from '@/lib/color';
import { useLang } from '@/lib/i18n';

const clamp01 = (n) => Math.min(1, Math.max(0, n));
const inkOn = (hex) => (contrast(hex, '#000000') >= contrast(hex, '#ffffff') ? '#000000' : '#ffffff');
const RAINBOW = 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)';
const SAVE_AFTER = 350;

function Swatch({ color, label, on, onClick, children, ...rest }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={on} title={label} {...rest}
      className={`grid aspect-square w-full max-w-12 place-items-center rounded-full transition-transform active:scale-90 ${on ? 'ring-2 ring-foreground ring-offset-[3px] ring-offset-card' : 'hover:scale-105'}`}
      style={{ background: color }}>
      {children || (on && <Check size={18} strokeWidth={3} style={{ color: inkOn(color) }} />)}
    </button>
  );
}

/** Ready-made accents plus a full picker for any other colour. */
export default function AccentPicker({ appearance }) {
  const { t } = useLang();
  const isCustom = appearance.accent === 'custom';
  const saved = accentHex(appearance);
  const [open, setOpen] = useState(isCustom);
  const [hsv, setHsv] = useState(() => hexToHsv(saved));
  const [text, setText] = useState(saved.toUpperCase());
  const area = useRef(null);
  const pending = useRef(null); // { hex, timer } not saved yet
  const hex = hsvToHex(hsv);

  const flush = useCallback(() => {
    if (!pending.current) return;
    const { hex: next, timer } = pending.current;
    clearTimeout(timer);
    pending.current = null;
    setCustomAccent(next);
  }, []);
  useEffect(() => flush, [flush]);

  // Follow changes made elsewhere: a preset, a reset, or another device.
  useEffect(() => {
    if (pending.current) return;
    setHsv((now) => (hsvToHex(now) === saved ? now : hexToHsv(saved)));
    setText(saved.toUpperCase());
  }, [saved]);

  // The whole app is repainted live; saving waits for a short pause.
  const choose = (next, typed) => {
    const nextHex = hsvToHex(next);
    setHsv(next);
    if (typed === undefined) setText(nextHex.toUpperCase());
    paintAccent(accentFromHex(nextHex));
    clearTimeout(pending.current?.timer);
    pending.current = { hex: nextHex, timer: setTimeout(flush, SAVE_AFTER) };
  };
  const chooseHex = (value, typed) => {
    const next = hexToHsv(value);
    // Greys have no hue: keep the slider where it was.
    choose(next.s === 0 ? { ...next, h: hsv.h } : next, typed);
  };

  const fromPointer = (e) => {
    const box = area.current.getBoundingClientRect();
    choose({ h: hsv.h, s: clamp01((e.clientX - box.left) / box.width), v: 1 - clamp01((e.clientY - box.top) / box.height) });
  };
  const onAreaKey = (e) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!move) return;
    e.preventDefault();
    choose({ h: hsv.h, s: clamp01(hsv.s + move[0]), v: clamp01(hsv.v + move[1]) });
  };
  const pickFromScreen = async () => {
    try { chooseHex((await new window.EyeDropper().open()).sRGBHex); } catch { /* cancelled */ }
  };

  const typedOk = !!normalizeHex(text);
  const recent = (Array.isArray(appearance.recentAccents) ? appearance.recentAccents : []).filter(normalizeHex);

  return (
    <div>
      <div className="grid grid-cols-8 justify-items-center gap-2.5 sm:gap-3">
        {ACCENTS.map((a) => (
          <Swatch key={a.id} color={accentHex({ accent: a.id })} label={t(a.labelKey)} on={appearance.accent === a.id}
            onClick={() => { flush(); setAppearance({ accent: a.id }); }} />
        ))}
        <Swatch color={isCustom ? hex : 'conic-gradient(#f33, #fc0, #3d3, #0cf, #63f, #f3a, #f33)'}
          label={t('settings.accent.pick')} on={isCustom} aria-expanded={open} data-testid="accent-custom"
          onClick={() => setOpen((o) => !o)}>
          {!isCustom && <Plus size={18} strokeWidth={3} className="text-white drop-shadow-[0_0_3px_#000]" />}
        </Swatch>
      </div>

      {open && (
        <div className="mt-4 rounded-2xl bg-background p-3 lg:grid lg:grid-cols-[minmax(0,1fr)_220px] lg:gap-4" data-testid="accent-panel">
          {/* Colour geometry never mirrors with the language. */}
          <div dir="ltr">
            <div ref={area} role="application" tabIndex={0} aria-label={`${t('settings.accent.area')} ${hex}`} data-testid="accent-area"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fromPointer(e); }}
              onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e); }}
              onKeyDown={onAreaKey}
              className="relative h-44 w-full cursor-crosshair touch-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-foreground"
              style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${hsv.h} 100% 50%)` }}>
              <span className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgba(0,0,0,.6)]"
                style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
            </div>
            <input type="range" min="0" max="359" value={Math.round(hsv.h) % 360} aria-label={t('settings.accent.hue')} data-testid="accent-hue"
              onChange={(e) => choose({ ...hsv, h: Number(e.target.value) })}
              className="hue-slider mt-4 block w-full" style={{ background: RAINBOW }} />
          </div>

          <div className="mt-4 space-y-3 lg:mt-0">
            <div className="flex items-center gap-2">
              <span className="h-11 w-11 shrink-0 rounded-xl border border-border" style={{ background: hex }} />
              <input value={text} dir="ltr" maxLength={7} spellCheck={false} autoCapitalize="characters" aria-label={t('settings.accent.hex')}
                aria-invalid={!typedOk} data-testid="accent-hex"
                onChange={(e) => { setText(e.target.value); const ok = normalizeHex(e.target.value); if (ok && e.target.value.replace('#', '').length === 6) chooseHex(ok, true); }}
                onKeyDown={(e) => { if (e.key === 'Enter' && typedOk) chooseHex(normalizeHex(text)); }}
                onBlur={() => { const ok = normalizeHex(text); if (ok && ok !== hex) chooseHex(ok); else setText(hex.toUpperCase()); }}
                className={`h-11 w-full min-w-0 rounded-xl border bg-card px-3 text-center text-sm font-bold tracking-wider text-foreground outline-none ${typedOk ? 'border-border focus:border-primary' : 'border-red-500/70'}`} />
              {'EyeDropper' in window && (
                <button type="button" onClick={pickFromScreen} aria-label={t('settings.accent.eyedropper')} title={t('settings.accent.eyedropper')}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-foreground hover:border-primary/50"><Pipette size={17} /></button>
              )}
            </div>
            {!typedOk && <p role="alert" className="text-xs text-red-400">{t('settings.accent.badHex')}</p>}
            {typedOk && isCustom && readableAccent(hex) !== hex && (
              <p className="text-xs leading-relaxed text-muted-foreground">{t('settings.accent.lifted')}</p>
            )}
            {recent.length > 0 && (
              <div>
                <p className="mb-2 text-xs text-muted-foreground">{t('settings.accent.recent')}</p>
                <div className="flex gap-2">
                  {recent.map((c) => (
                    <button key={c} type="button" onClick={() => chooseHex(c)} aria-label={c} title={c}
                      className="h-8 w-8 rounded-lg border border-white/15 active:scale-90" style={{ background: c }} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
