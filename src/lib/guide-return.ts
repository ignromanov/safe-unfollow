/**
 * Router state on a link to the guide from a page the reader should come back to: closing the
 * guide steps back to that entry instead of leaving a second copy of the page in the history.
 */
export const RETURNS_BACK = { returnsBack: true } as const;

export function returnsBack(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as Partial<typeof RETURNS_BACK>).returnsBack === true
  );
}
