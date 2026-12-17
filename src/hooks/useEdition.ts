import { useSyncExternalStore } from 'react';

import { getEdition, isKeyless, type Edition } from '@/lib/pro/edition';

// The address does not change while the page lives.
const subscribe = () => () => {};
// Prerendered HTML does not know its address, so the hydration frame must not claim one.
const getServerSnapshot = (): Edition => (isKeyless() ? 'limited' : 'sold');

export function useEdition(): Edition {
  return useSyncExternalStore(subscribe, getEdition, getServerSnapshot);
}
