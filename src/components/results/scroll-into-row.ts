// The list rail's ps-3 and pe-[21px]: the second one is the 18px fade and an item's 3px focus ring.
// The row of ready-made lists has 16px on both sides and no fade, so these fit it as well.
const START_INSET = 12;
const END_INSET = 21;

/** Moves the row, never the page, until the item is clear of both insets. */
export function showItem(scroller: HTMLElement, item: Element | null) {
  const view = scroller.getBoundingClientRect();
  // No width: the row is hidden, as it is from `lg`.
  if (!item || view.width === 0) return;

  const rtl = scroller.closest('[dir]')?.getAttribute('dir') === 'rtl';
  const min = view.left + (rtl ? END_INSET : START_INSET);
  const max = view.right - (rtl ? START_INSET : END_INSET);
  const { left, right } = item.getBoundingClientRect();
  const distance = left < min ? left - min : right > max ? right - max : 0;
  if (distance !== 0) scroller.scrollBy({ left: distance, behavior: 'instant' });
}
