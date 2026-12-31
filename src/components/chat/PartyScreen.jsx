import { Suspense, lazy, useEffect } from 'react';
import { useParty, watchScreen } from '@/lib/chat/party';

const PartyLayer = lazy(() => import('./PartyLayer'));

/** Sits in the player's box beside the <video>, so it is seen in full screen too. */
export default function PartyScreen({ videoRef, quiet, low }) {
  const party = useParty();
  useEffect(() => (videoRef.current ? watchScreen(videoRef.current) : undefined), [videoRef]);
  return party.on ? <Suspense fallback={null}><PartyLayer party={party} videoRef={videoRef} quiet={quiet} low={low} /></Suspense> : null;
}
