import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { onTalkOpen } from '@/lib/talk';
import OverlayBoundary from '@/components/OverlayBoundary';

const TalkSheet = lazy(() => import('./TalkSheet'));

/** Mounted once in the app: any page, player or reader opens a discussion through openTalk(). */
export default function TalkHost() {
  const [talk, setTalk] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => onTalkOpen((next) => { setTalk({ ...next, k: Date.now() }); setOpen(true); }), []);
  const close = useCallback(() => setOpen(false), []);
  if (!talk) return null;
  return (
    <OverlayBoundary resetKey={`talk:${talk.k}`} onClose={close}>
      <Suspense fallback={null}><TalkSheet start={talk} open={open} onClose={close} /></Suspense>
    </OverlayBoundary>
  );
}
