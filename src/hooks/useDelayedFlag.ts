import { useEffect, useRef, useState } from 'react';

interface DelayedFlagOptions {
  /** Show only if `active` lasts this long, so a fast answer never flashes a loader. */
  delayMs?: number;
  /** Once shown, stay at least this long, so a loader never blinks off as it appears. */
  minMs?: number;
  /** Show on the first render (a slot that had nothing before inherits the loader). */
  immediate?: boolean;
}

/**
 * Debounces a pending state into a loader flag: false for answers faster than `delayMs`,
 * and held for at least `minMs` once it turns true.
 */
export function useDelayedFlag(
  active: boolean,
  { delayMs = 200, minMs = 300, immediate = false }: DelayedFlagOptions = {}
): boolean {
  const [shown, setShown] = useState(active && immediate);
  const shownAt = useRef<number | null>(shown ? Date.now() : null);

  useEffect(() => {
    if (active) {
      if (shown) return;
      const id = setTimeout(() => {
        shownAt.current = Date.now();
        setShown(true);
      }, delayMs);
      return () => clearTimeout(id);
    }
    if (!shown) return;
    const left = minMs - (Date.now() - (shownAt.current ?? 0));
    if (left <= 0) {
      shownAt.current = null;
      setShown(false);
      return;
    }
    const id = setTimeout(() => {
      shownAt.current = null;
      setShown(false);
    }, left);
    return () => clearTimeout(id);
  }, [active, shown, delayMs, minMs]);

  return shown;
}
