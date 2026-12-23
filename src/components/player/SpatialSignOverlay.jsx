import { useState } from 'react';
import { Check, Copy, MoreHorizontal, X } from 'lucide-react';

const PURPLE = '#8b5cf6';

function pct(value) { return `${Math.max(0, Math.min(100, value))}%`; }

/**
 * Frame-anchored translation labels. Coordinates are percentages of the video
 * picture, not the player shell, so letterboxing and theater/fullscreen all
 * stay aligned.
 */
export default function SpatialSignOverlay({ signs = [], frame = { left: 0, top: 0, width: 100, height: 100 }, placement = 'side', onCopy, onDismiss, lang = 'ar' }) {
  const [active, setActive] = useState(null);
  const [menu, setMenu] = useState(null);
  const [copied, setCopied] = useState('');
  if (!signs.length) return null;
  const ar = lang === 'ar';

  return (
    <div className="pointer-events-none absolute inset-0 z-[9] overflow-hidden" dir="ltr">
      {signs.map((sign, index) => {
        const box = sign.box || { x: 0, y: 0, w: 10, h: 4 };
        const left = frame.left + (box.x / 100) * frame.width;
        const top = frame.top + (box.y / 100) * frame.height;
        const width = (box.w / 100) * frame.width;
        const height = (box.h / 100) * frame.height;
        const rightEdge = left + width;
        const flip = placement === 'side' && rightEdge + 25 > 100;
        const overlay = placement === 'overlay';
        const isActive = active === index;
        // Scale the label with the detected text box: a large sign gets a
        // readable label, a tiny sound effect stays compact.
        const labelPx = Math.max(9, Math.min(23, 8 + (box.h || 4) * 1.35));
        const menuOpen = menu === index;
        const pillLeft = overlay ? left + width / 2 : (flip ? left : rightEdge);
        const pillTop = overlay ? top + height / 2 : top + height / 2;
        return (
          <div key={sign.id || `${sign.original}-${index}`} className="absolute">
            <button
              type="button"
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive((v) => (v === index ? null : v))}
              onClick={() => setActive((v) => (v === index ? null : index))}
              className="pointer-events-auto absolute rounded-md border transition-colors"
              style={{
                left: pct(left), top: pct(top), width: pct(width), height: pct(height),
                borderColor: isActive ? '#c4b5fd' : 'rgba(139,92,246,.35)',
                background: isActive ? 'rgba(139,92,246,.12)' : 'transparent',
                boxShadow: isActive ? '0 0 0 1px rgba(139,92,246,.35)' : 'none',
              }}
              aria-label={ar ? 'إظهار ترجمة النص' : 'Show text translation'}
            />
            {!overlay && (
              <span
                className="pointer-events-none absolute h-px"
                style={{
                  top: pct(pillTop), left: pct(flip ? left - 1.8 : rightEdge), width: '1.8%',
                  background: `linear-gradient(90deg, ${PURPLE}, rgba(139,92,246,.05))`,
                  transform: flip ? 'scaleX(-1)' : undefined,
                }}
              />
            )}
            <div
              className="pointer-events-auto absolute w-max max-w-[min(240px,42vw)] rounded-xl border p-2 text-start shadow-[0_10px_35px_rgba(0,0,0,.55)] backdrop-blur-md"
              style={{
                left: pct(pillLeft), top: pct(pillTop),
                transform: overlay
                  ? 'translate(-50%,-50%)'
                  : `translate(${flip ? 'calc(-100% - 8px)' : '8px'}, -50%)`,
                background: 'rgba(15,15,19,.84)',
                borderColor: isActive ? 'rgba(196,181,253,.65)' : 'rgba(139,92,246,.42)',
                borderInlineStartWidth: 2,
                borderInlineStartColor: PURPLE,
              }}
              dir="auto"
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive((v) => (v === index ? null : v))}
            >
              <div className="flex items-start gap-1.5">
                <button
                  type="button"
                  onClick={() => onCopy?.(sign.text || '')}
                  className="block max-w-full flex-1 text-start font-bold leading-snug text-white hover:text-[#c4b5fd]"
                  style={{ fontSize: labelPx }}
                  title={ar ? 'نسخ الترجمة' : 'Copy translation'}
                >
                  {sign.text || sign.original}
                </button>
                <button
                  type="button"
                  onClick={() => setMenu((value) => (value === index ? null : index))}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-white/45 hover:bg-white/10 hover:text-white"
                  aria-label={ar ? 'خيارات الترجمة' : 'Translation options'}
                >
                  <MoreHorizontal size={13} />
                </button>
              </div>
              {menuOpen && (
                <div className="mt-1 space-y-1 rounded-lg border border-white/10 bg-black/70 p-1">
                  <button type="button"
                    onClick={() => { onCopy?.(sign.text || sign.original); setCopied(`t${index}`); setTimeout(() => setCopied(''), 1200); }}
                    className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-start text-[9.5px] font-bold text-white/70 hover:bg-white/10 hover:text-white">
                    {copied === `t${index}` ? <Check size={11} /> : <Copy size={11} />} {ar ? 'نسخ الترجمة' : 'Copy translation'}
                  </button>
                  {sign.original && sign.original !== sign.text && (
                    <button type="button"
                      onClick={() => { onCopy?.(sign.original); setCopied(`o${index}`); setTimeout(() => setCopied(''), 1200); }}
                      className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-start text-[9.5px] font-bold text-white/55 hover:bg-white/10 hover:text-white">
                      {copied === `o${index}` ? <Check size={11} /> : <Copy size={11} />} {ar ? 'نسخ النص الأصلي' : 'Copy original'}
                    </button>
                  )}
                </div>
              )}
              {sign.original && sign.text && sign.text !== sign.original && (
                <button
                  type="button"
                  onClick={() => onCopy?.(sign.original)}
                  className="mt-0.5 block max-w-full truncate text-start text-[9px] leading-snug text-white/40 hover:text-white/70"
                  title={ar ? 'نسخ النص الياباني' : 'Copy Japanese text'}
                >
                  {sign.original}
                </button>
              )}
            </div>
          </div>
        );
      })}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="pointer-events-auto absolute end-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white/70 backdrop-blur-md hover:text-white"
          aria-label={ar ? 'إغلاق ترجمة الشاشة' : 'Dismiss screen translation'}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
