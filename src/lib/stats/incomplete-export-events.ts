import { AnalyticsEvents } from './constants';
import { trackEvent } from './core';

export type IncompleteExportAction = 'view' | 'guide' | 'open_anyway';

/**
 * The full-screen notice for a followers list that looks cut short (GH#327). One `view` per
 * showing, so views without a `guide` or `open_anyway` are readers who chose neither.
 *
 * Not on the `analytics` object in `events.ts`: that object is in the byte-budgeted entry chunk,
 * and only /results and /cleanup show the notice.
 */
export function trackIncompleteExport(action: IncompleteExportAction): void {
  trackEvent(AnalyticsEvents.INCOMPLETE_EXPORT_SCREEN, { action });
}
