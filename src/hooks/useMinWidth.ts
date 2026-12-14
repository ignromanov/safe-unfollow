import { useEffect, useState } from 'react';

/**
 * Whether the viewport is at least `px` wide. False until measured, so the server render and the
 * first client render agree; use it only for parts that are client-rendered anyway.
 */
export function useMinWidth(px: number): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(min-width: ${px}px)`);
    setMatches(mq.matches);
    const handler = (event: MediaQueryListEvent) => setMatches(event.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [px]);

  return matches;
}
