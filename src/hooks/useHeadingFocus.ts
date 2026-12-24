import type { ListId } from '@/components/results/list-visuals';
import { useEffect, useRef, useState } from 'react';

/**
 * Focus for a press that opens the whole file and removes its own button: it goes to the heading,
 * which says what is open now. `landed` holds until another list is opened. Meanwhile the heading's
 * live region has to be off, or a screen reader says the heading twice.
 */
export function useHeadingFocus(openList: ListId | null) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [landed, setLanded] = useState(false);
  if (landed && openList !== 'all') setLanded(false);

  useEffect(() => {
    if (landed) titleRef.current?.focus();
  }, [landed]);

  return { titleRef, landed, landOnHeading: () => setLanded(true) };
}
