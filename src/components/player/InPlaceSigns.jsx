/**
 * On-screen text replaced where it stands: the lettering is painted out with
 * the picture around it, and the translation is written there at the same size
 * and colour. While the video plays the paint follows the picture, and a
 * translation leaves as soon as its original does.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { boxPrint, fillBehind, samePrint, toGray } from '@/lib/textRegions';
import { SUB_FONT, luminance, toHex } from '@/lib/subStyle';
import { useBox } from './Sheet';

const PAINT_WIDTH = 640;
const EVERY = 110; // ms between repaints while playing

const inPixels = (box, w, h) => ({
  x0: (box.x / 100) * w, y0: (box.y / 100) * h, x1: ((box.x + box.w) / 100) * w, y1: ((box.y + box.h) / 100) * h,
});

let ruler = null;
function widthOf(text, px) {
  ruler = ruler || document.createElement('canvas').getContext('2d');
  ruler.font = `700 ${px}px ${SUB_FONT}`;
  return ruler.measureText(text).width;
}

/** Same visual size as the original; a long translation shrinks a little, then takes a second line. */
export function signType(text, w, h, vertical, measure = widthOf) {
  if (vertical) {
    const room = w * 3.4;
    return { size: Math.max(8, Math.min(w * 0.62, 26)), width: room, wrap: true };
  }
  const natural = Math.max(6, h * 0.7);
  const wide = measure(text, natural);
  if (wide <= w * 1.12) return { size: natural, width: w, wrap: false };
  const size = Math.max(6, natural * Math.max(0.68, (w * 1.12) / wide));
  return { size, width: Math.max(w, Math.min(measure(text, size) + 2, w * 1.7)), wrap: measure(text, size) > w * 1.7 };
}

export default function InPlaceSigns({ signs, frame, videoRef, paused, low = false, lang = 'ar', onGone, onCopy, onDismiss }) {
  const root = useRef(null);
  const paint = useRef(null);
  const size = useBox(root);
  const [open, setOpen] = useState('');
  const gone = useRef(onGone);
  gone.current = onGone;
  const painted = useMemo(() => signs.filter((s) => s.kind === 'ocr'), [signs]);
  const ar = lang === 'ar';

  useEffect(() => {
    const canvas = paint.current;
    const video = videoRef.current;
    if (!canvas || !video?.videoWidth || !painted.length) return undefined;
    const w = Math.min(PAINT_WIDTH, video.videoWidth);
    const h = Math.round((w * video.videoHeight) / video.videoWidth);
    canvas.width = w; canvas.height = h;
    const out = canvas.getContext('2d');
    const work = document.createElement('canvas');
    work.width = w; work.height = h;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    const missed = new Map();
    const hidden = new Set();
    const draw = (watch) => {
      let shot;
      try { ctx.drawImage(video, 0, 0, w, h); shot = ctx.getImageData(0, 0, w, h); } catch { return; }
      const gray = watch ? toGray(shot.data, w, h) : null;
      if (watch) {
        for (const s of painted) {
          if (!s.print || hidden.has(s.id)) continue;
          const still = samePrint(s.print, boxPrint(gray, w, h, inPixels(s.box, w, h))) > 0.55;
          const n = still ? 0 : (missed.get(s.id) || 0) + 1;
          missed.set(s.id, n);
          if (n >= 2) hidden.add(s.id);
        }
      }
      const live = painted.filter((s) => !hidden.has(s.id));
      out.clearRect(0, 0, w, h);
      fillBehind(shot.data, w, h, live.map((s) => inPixels(s.box, w, h)), 2).forEach((patch) => {
        if (!patch) return;
        const piece = document.createElement('canvas');
        piece.width = patch.w; piece.height = patch.h;
        piece.getContext('2d').putImageData(new ImageData(patch.data, patch.w, patch.h), 0, 0);
        out.drawImage(piece, patch.x, patch.y);
      });
      if (watch && hidden.size) gone.current?.([...hidden]);
    };
    draw(false);
    if (paused) return undefined;
    const timer = setInterval(() => draw(true), EVERY);
    return () => clearInterval(timer);
  }, [painted, paused, videoRef]);

  // A tap on a translation shows what was written there.
  useEffect(() => { if (open && !signs.some((s) => s.id === open)) setOpen(''); }, [open, signs]);
  const picked = signs.find((s) => s.id === open);

  return (
    <>
      <div ref={root} className="pointer-events-none absolute z-[9] overflow-hidden duration-200 animate-in fade-in motion-reduce:animate-none"
        style={{ left: `${frame.left}%`, top: `${frame.top}%`, width: `${frame.width}%`, height: `${frame.height}%` }} dir="ltr">
        <canvas ref={paint} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        {signs.map((sign) => {
          const { x, y, w, h } = sign.box;
          const bw = (w / 100) * size.w; const bh = (h / 100) * size.h;
          const text = sign.text || sign.original;
          const type = signType(text, bw, bh, sign.vertical);
          const centred = Math.abs(x + w / 2 - 50) < 4 || sign.vertical;
          // Arabic lines share the original's right edge, Latin ones its left.
          const place = centred
            ? { left: Math.min(Math.max(0, ((x + w / 2) / 100) * size.w - type.width / 2), Math.max(0, size.w - type.width)) }
            : ar ? { right: Math.max(0, size.w - ((x + w) / 100) * size.w) } : { left: (x / 100) * size.w };
          const ink = sign.color ? toHex(...sign.color) : '#ffffff';
          const halo = luminance(ink) > 0.45 ? 'rgba(0,0,0,.75)' : 'rgba(255,255,255,.7)';
          return (
            <button key={sign.id} type="button" dir="auto"
              onClick={(e) => { e.stopPropagation(); setOpen((v) => (v === sign.id ? '' : sign.id)); }}
              aria-label={text}
              className="pointer-events-auto absolute flex items-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              style={{
                ...place, top: (y / 100) * size.h, minHeight: bh, width: type.width,
                justifyContent: centred ? 'center' : 'flex-start', textAlign: centred ? 'center' : 'start',
                color: ink, fontFamily: SUB_FONT, fontWeight: 700, fontSize: type.size, lineHeight: 1.15,
                whiteSpace: type.wrap ? 'normal' : 'nowrap', textShadow: `0 0 3px ${halo}, 0 1px 2px ${halo}`,
              }}>
              {text}
            </button>
          );
        })}
      </div>
      {picked && (
        <div dir="auto" className="absolute inset-x-0 top-[max(14px,env(safe-area-inset-top))] z-[41] mx-auto flex w-max max-w-[80%] items-center gap-3 rounded-2xl bg-black/85 py-2 pe-2 ps-4 text-white shadow-xl duration-150 animate-in fade-in slide-in-from-top-2">
          <span className="min-w-0 text-start">
            <span className="block truncate text-[14px] font-bold">{picked.original}</span>
            <span className="block truncate text-[12px] text-white/65">{picked.text}</span>
          </span>
          <button type="button" onClick={() => onCopy?.(picked.original)} aria-label={ar ? 'نسخ النص الأصلي' : 'Copy the original'}
            className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full text-primary hover:bg-white/10"><Copy size={17} /></button>
          <button type="button" onClick={() => setOpen('')} aria-label={ar ? 'إغلاق' : 'Close'}
            className="-ms-3 grid h-10 w-10 flex-shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10"><X size={17} /></button>
        </div>
      )}
      {onDismiss && !picked && (
        <button type="button" onClick={onDismiss} aria-label={ar ? 'إظهار النص الأصلي' : 'Show the original text'}
          className={`absolute right-[max(12px,env(safe-area-inset-right))] z-[22] grid h-10 w-10 place-items-center rounded-full bg-black/60 text-white/85 transition-[top] duration-300 hover:text-white ${low ? 'top-[calc(env(safe-area-inset-top)+58px)]' : 'top-[max(12px,env(safe-area-inset-top))]'}`}>
          <X size={18} />
        </button>
      )}
    </>
  );
}
