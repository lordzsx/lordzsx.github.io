import { useEffect, useRef } from 'react';
import { useBackClose } from '@/hooks/useBackClose';

// Open layers, newest last: Esc closes one at a time, as the phone's back button does.
const layers = [];
if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !layers.length) return;
  e.preventDefault(); e.stopPropagation();
  layers[layers.length - 1].current();
}, true);

export function useLayer(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useBackClose(open, onClose);
  useEffect(() => {
    if (!open) return undefined;
    layers.push(close);
    return () => { const i = layers.indexOf(close); if (i >= 0) layers.splice(i, 1); };
  }, [open]);
}
