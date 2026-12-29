import { useSyncExternalStore } from 'react';
import { currentAccountId } from './accountScope';
import { CONTINUE_EVENT, getContinue } from './continueStore';

// One parsed copy for a whole page of cards; every card would otherwise parse
// the saved list again.
let index = null;
let owner = null;
const read = () => {
  const uid = currentAccountId();
  if (uid !== owner) { owner = uid; index = null; }
  if (!index) index = new Map(getContinue().map((entry) => [entry.key, entry]));
  return index;
};
const subscribe = (notify) => {
  const refresh = () => { index = null; notify(); };
  const events = [CONTINUE_EVENT, 'storage', 'zord_data_changed'];
  events.forEach((name) => window.addEventListener(name, refresh));
  return () => events.forEach((name) => window.removeEventListener(name, refresh));
};

/** Where the reader stopped, by "anime:123" / "manga:123". */
export function useContinueIndex() {
  return useSyncExternalStore(subscribe, read);
}
