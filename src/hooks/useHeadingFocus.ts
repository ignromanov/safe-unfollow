import type { ListId } from '@/components/results/list-visuals';
import { useEffect, useRef, useState } from 'react';

/**
 * Focus for a press that opens a list and removes its own button: it goes to the heading, which
 * says what is open now. `landed` holds until another list is opened. Meanwhile the heading's live
 * region has to be off, or a screen reader says the heading twice.
 */
export function useHeadingFocus(openList: ListId | null) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // An object, so that landing again on a list that is still open moves the focus again.
  const [landing, setLanding] = useState<{ on: ListId } | null>(null);
  if (landing && openList !== landing.on) setLanding(null);

  useEffect(() => {
    if (landing) titleRef.current?.focus();
  }, [landing]);

  return {
    titleRef,
    landed: landing !== null,
    /** Called with the list the press opens, together with the change itself. */
    landOnHeading: (on: ListId) => setLanding({ on }),
  };
}
