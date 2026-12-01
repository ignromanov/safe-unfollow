/**
 * The one `import()` of ProFlows in the entry chunk (v1.8 · 06): each dynamic import
 * there also writes its dependency list into the entry, so `ProSheetMount`'s lazy()
 * and the warm-ups on intent share this call rather than adding a second.
 */
export const loadProFlows = () => import('@/components/pro/ProFlows');

/**
 * Starts the Pro chunk on intent (hover, focus, press), so the tap that follows finds
 * it loaded. A failure is dropped here: the lazy render reports it through its boundary.
 */
export function warmProFlows(): void {
  loadProFlows().catch(() => {});
}
