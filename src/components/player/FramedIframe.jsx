import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Frame, MoveVertical, RotateCcw, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import {
  effectiveZoom, frameStyle, normalizeFrame, readStoredFrame, smartFrame, writeStoredFrame,
} from '@/lib/media/frame';

const PANEL_PRESETS = [
  { key: 'auto', ar: 'تلقائي', en: 'Auto' },
  { key: 'none', ar: 'بدون قص', en: 'No crop' },
  { key: 'fill', ar: 'ملء', en: 'Fill' },
];

/**
 * An iframe viewport with a persistent crop editor. Cross-origin pages do not
 * expose their player bounds, so the source's measured header offset is used as
 * the smart default and the viewer can fine-tune it once per host.
 */
export default function FramedIframe({
  src, title, sandbox, allow, referrerPolicy = 'no-referrer', iframeRef,
  onLoad, onError, initialOffset = 0, defaultCrop = 0, defaultZoom = 1.14,
  storageUrl = src, className = '', iframeClassName = '', controls = true,
}) {
  const { lang } = useLang();
  const ar = lang === 'ar';
  const boxRef = useRef(null);
  const dragRef = useRef(null);
  const [height, setHeight] = useState(0);
  const [saved, setSaved] = useState(() => readStoredFrame(storageUrl));
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setSaved(readStoredFrame(storageUrl));
    setOpen(false);
  }, [storageUrl]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const measure = () => setHeight(box.getBoundingClientRect().height || 0);
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(box);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const fallback = useMemo(
    () => smartFrame({ offset: initialOffset, height, defaultCrop, zoom: defaultZoom }),
    [defaultCrop, defaultZoom, height, initialOffset],
  );
  const frame = saved || fallback;
  const shownZoom = Math.round(effectiveZoom(frame) * 100);
  const frameRef = useRef(frame);
  frameRef.current = frame;

  const update = useCallback((patch) => {
    const next = normalizeFrame({
      ...frameRef.current,
      ...(typeof patch === 'function' ? patch(frameRef.current) : patch),
    });
    frameRef.current = next;
    setSaved(next);
    writeStoredFrame(storageUrl, next);
  }, [storageUrl]);

  const applyPreset = (key) => {
    if (key === 'auto') update(fallback);
    else if (key === 'none') update({ y: 0, zoom: 1 });
    else update({ y: 0, zoom: 1.08 });
  };

  const startDrag = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = { clientY: event.clientY, y: frameRef.current.y };
    setDragging(true);
  };

  const moveDrag = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const travel = height > 0 ? height : 800;
    update({ y: drag.y - ((event.clientY - drag.clientY) / travel) * 100 });
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const sliderClass = 'h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#a78bfa]';

  return (
    <div ref={boxRef} className={`relative overflow-hidden bg-black ${className}`}>
      <iframe
        key={src}
        ref={iframeRef}
        src={src}
        title={title}
        allow={allow}
        allowFullScreen
        referrerPolicy={referrerPolicy}
        sandbox={sandbox}
        onLoad={onLoad}
        onError={onError}
        className={`absolute border-0 bg-black ${iframeClassName}`}
        style={{ ...frameStyle(frame), willChange: 'transform' }}
      />

      {open && (
        <div
          className={`absolute inset-0 z-20 touch-none bg-transparent ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={() => update(fallback)}
          role="presentation"
        >
          <div className="pointer-events-none absolute inset-3 rounded-2xl border border-dashed border-white/45" />
          {!dragging && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border border-white/15 bg-black/65 px-3 py-2 text-[11px] font-bold text-white/85 backdrop-blur-md">
              <MoveVertical size={14} /> {ar ? 'اسحب الصورة لضبط الإطار' : 'Drag the frame to adjust'}
            </div>
          )}
        </div>
      )}

      {controls && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="absolute left-3 z-30 flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 text-[10.5px] font-black text-white/85 backdrop-blur-md transition-colors hover:bg-white/15"
          style={{ top: 'calc(var(--safe-top, 0px) + 0.75rem)' }}
          aria-label={ar ? 'تأطير الصورة' : 'Frame image'}
        >
          <Frame size={13} /> {ar ? 'تأطير' : 'Frame'}
        </button>
      )}

      {open && (
        <div
          className="absolute inset-x-2 bottom-2 z-30 mx-auto max-w-md rounded-2xl border border-white/15 bg-[#111114]/95 p-3 text-white shadow-2xl backdrop-blur-xl"
          style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
          dir={ar ? 'rtl' : 'ltr'}
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[11.5px] font-black">
              <Frame size={14} /> {ar ? 'تأطير الصورة' : 'Image framing'}
            </p>
            <button type="button" onClick={() => setOpen(false)} aria-label={ar ? 'إغلاق' : 'Close'}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-white/20">
              <X size={15} />
            </button>
          </div>

          <div className="flex gap-1.5">
            {PANEL_PRESETS.map((preset) => (
              <button key={preset.key} type="button" onClick={() => applyPreset(preset.key)}
                className="h-8 flex-1 rounded-lg border border-white/10 bg-white/[0.07] text-[10px] font-black text-white/75 hover:bg-white/15">
                {ar ? preset.ar : preset.en}
              </button>
            ))}
            <button type="button" onClick={() => update(fallback)} aria-label={ar ? 'إعادة ضبط' : 'Reset'}
              className="flex h-8 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.07] text-white/75 hover:bg-white/15">
              <RotateCcw size={13} />
            </button>
          </div>

          <label className="mt-3 block">
            <span className="mb-1 flex items-center justify-between text-[9.5px] font-black uppercase tracking-[0.12em] text-white/45">
              <span>{ar ? 'القص من الأعلى' : 'Top crop'}</span>
              <span className="tabular-nums text-white/70">{Math.round(frame.y)}%</span>
            </span>
            <input type="range" min="0" max="40" step="1" value={Math.round(frame.y)}
              onChange={(event) => update({ y: Number(event.target.value) })}
              className={sliderClass} />
          </label>

          <label className="mt-2.5 block">
            <span className="mb-1 flex items-center justify-between text-[9.5px] font-black uppercase tracking-[0.12em] text-white/45">
              <span>{ar ? 'تكبير الصورة' : 'Zoom'}</span>
              <span className="tabular-nums text-white/70">{shownZoom}%</span>
            </span>
            <input type="range" min="100" max="200" step="2" value={shownZoom}
              onChange={(event) => update({ zoom: Number(event.target.value) / 100 })}
              className={sliderClass} />
          </label>

          <p className="mt-2 text-center text-[9px] font-bold text-white/35">
            {ar ? 'اضغط مرتين على الصورة للعودة إلى الإطار التلقائي' : 'Double-tap the frame to reset'}
          </p>
        </div>
      )}
    </div>
  );
}
