import { useEffect, useState } from 'react';
import { FranchiseAddDialog } from './Franchise';
import { ASK_EVENT } from '@/lib/franchiseSync';

/** Mounted once in the app: shows the "add the whole series" popup after any add to the library. */
export default function FranchiseAskHost() {
  const [ask, setAsk] = useState(null);
  useEffect(() => {
    const on = (e) => setAsk({ ...e.detail, k: Date.now() });
    window.addEventListener(ASK_EVENT, on);
    return () => window.removeEventListener(ASK_EVENT, on);
  }, []);
  if (!ask) return null;
  return <FranchiseAddDialog key={ask.k} type={ask.type} malId={ask.malId} addedStatus={ask.addedStatus} onClose={() => setAsk(null)} />;
}
