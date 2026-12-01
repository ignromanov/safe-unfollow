/**
 * The two moments of ProChip motion that start in the lazy key dialog and play in
 * the header (design system: ProChip → Motion). Classes on <html>, read only by
 * styles.css, so the header chip in the entry chunk carries none of it.
 */
const CHECKING = 'su-pro-checking';
const POP = 'su-pro-pop';
// Longer than the 1.6s ring, so the class never cuts the animation short.
const POP_MS = 2000;

/** The header chip's light loops while a key is being checked. */
export function setProChecking(checking: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle(CHECKING, checking);
}

/** Once, after an activation: the chip's spark pops and a ring fades. */
export function playProActivation(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.add(POP);
  window.setTimeout(() => root.classList.remove(POP), POP_MS);
}
