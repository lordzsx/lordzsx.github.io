import { useEffect, useRef } from 'react';
import { useIsPresent } from 'framer-motion';
import { backStack } from '@/lib/backStack';

/** While `open`, one back press (phone, gesture or browser) calls `onClose` instead of leaving the page. */
export function useBackClose(open, onClose) {
  // A window playing its closing animation is already closed for this purpose.
  const present = useIsPresent();
  const active = Boolean(open) && present;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => (active ? backStack().add(() => close.current?.()) : undefined), [active]);
}
