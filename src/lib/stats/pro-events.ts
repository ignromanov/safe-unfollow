import { AnalyticsEvents } from './constants';
import { enqueueEvent, trackNavigating } from './queue';
import type { PassPlan, ProPlan, ProSheetSource } from '@/lib/export/pro-plans';
import type { ExportFormat as ExportFileFormat } from '@/lib/export/types';

/** The page the header's Pro button was pressed on. */
export type ProPage =
  'home' | 'upload' | 'results' | 'cleanup' | 'sample' | 'privacy' | 'terms' | 'other';

/** The grey "soon" rows on the Pro sheet. */
export const SOON_FEATURES = ['suggestions', 'smart_lists', 'date_sort'] as const;
export type SoonFeature = (typeof SOON_FEATURES)[number];

/** Calendar days since the previous Pro visit, bucketed in the browser. */
export type DaysBucket = '0' | '1' | '2-3' | '4-7' | '8-14' | '15-30' | '30+';

/** Whole seconds the Pro sheet stayed open, rounded down, bucketed in the browser. */
type OpenForBucket = '0-2' | '3-9' | '10-29' | '30+';

function openForBucket(openMs: number): OpenForBucket {
  if (openMs < 3_000) return '0-2';
  if (openMs < 10_000) return '3-9';
  if (openMs < 30_000) return '10-29';
  return '30+';
}

/**
 * v1.8 Pro emitters that only lazy chunks call (the Pro sheet, the format
 * chooser, the daily check). Deliberately NOT on `analytics` in `events.ts`:
 * that object is in the entry chunk, held to `perf:budget` — the same reason
 * `filterTelemetry` lives apart. An object so a test can spy on it.
 *
 * All batched except checkoutStart, which precedes a navigation and goes through
 * trackNavigating.
 */
export const proTelemetry = {
  /** A tap on a grey "soon" row — interest in a feature that is not built yet. */
  featureInterest: (feature: SoonFeature) => {
    enqueueEvent(AnalyticsEvents.PRO_FEATURE_INTEREST, { feature });
  },

  /**
   * The folded "soon" list was opened, once per Pro sheet. Without it, zero
   * `pro_feature_interest` cannot be told from rows nobody saw.
   */
  soonExpand: (source: ProSheetSource) => {
    enqueueEvent(AnalyticsEvents.PRO_SOON_EXPAND, { source });
  },

  planSelect: (plan: PassPlan) => {
    enqueueEvent(AnalyticsEvents.PRO_PLAN_SELECT, { plan });
  },

  /**
   * `export_format`, not `format`: upload events use `format` for the
   * archive's shape, where `html` means an HTML Instagram export — the same
   * reason `free_export_download` names it this way.
   */
  exportFormatSelect: (format: ExportFileFormat, unlocked: boolean) => {
    enqueueEvent(AnalyticsEvents.EXPORT_FORMAT_SELECT, { export_format: format, unlocked });
  },

  /**
   * One per visit of a Pro browser (`pro-visit.ts` dedupes). No bucket on the
   * first visit this browser records: absent means not measured, never zero.
   */
  visit: (plan: ProPlan, daysSinceLast?: DaysBucket) => {
    enqueueEvent(AnalyticsEvents.PRO_VISIT, {
      plan,
      ...(daysSinceLast !== undefined && { days_since_last: daysSinceLast }),
    });
  },

  // locale and row_count are the two dimensions the paywall cannot be tuned
  // without: GH#25 (PAYWALL_MIN_ROWS against real selection sizes) and the
  // Indonesian share of the audience. Batched, so this divides the same
  // population as checkout_start — both gate on the analytics tag being in the
  // DOM, where trackEvent gates on the script having executed.
  //
  // v1.8 · 09: `source` says where the Pro sheet was opened from. One series
  // across all of them (lumen-cro: no separate pro_sheet_view), comparable
  // across the release boundary by `source = export`.
  //
  // `after_save: true` marks a sheet opened from the free export's receipt (E01). Only
  // true or absent, never false, and `source` stays 'export', so the export series and
  // its `row_count` stay whole and only the after_save rows are new
  // (measurement-boundaries.md). Umami only: never in the checkout link or Dodo metadata.
  paywallView: (locale: string, source: ProSheetSource, rowCount?: number, afterSave?: true) => {
    enqueueEvent(AnalyticsEvents.PAYWALL_VIEW, {
      locale,
      source,
      // Export path only: the header, the ads link and the lapsed banner open
      // the sheet with no list in hand. Absent, never zero. Inline, because
      // the allowlist gate reads each payload where it is built.
      ...(source === 'export' && rowCount !== undefined && { row_count: rowCount }),
      ...(afterSave && { after_save: true }),
    });
  },

  // Fires only for the three Radix-driven closes (X, Escape, overlay click) —
  // not for checkout (navigates away without touching the dialog's open
  // state) or manual key entry (closes the paywall by calling setState
  // directly, bypassing this handler). Both of those already have their own
  // event, and double-counting them here would corrupt the one ratio this
  // event exists to produce.
  // Carries `source` too, or dismissals could not be divided by views per source.
  // `after_save` as on paywall_view, so dismissals divide by views of the same kind.
  // `open_for` is measured here because batched events share one created_at, so the gap
  // between view and dismiss cannot be read from the database. `plan` is the pass selected
  // at closing, the preselected one included. Both absent: an older bundle.
  paywallDismiss: (
    locale: string,
    source: ProSheetSource,
    plan: PassPlan,
    openMs: number,
    rowCount?: number,
    afterSave?: true
  ) => {
    enqueueEvent(AnalyticsEvents.PAYWALL_DISMISS, {
      locale,
      source,
      plan,
      open_for: openForBucket(openMs),
      // Export path only: the header, the ads link and the lapsed banner open
      // the sheet with no list in hand. Absent, never zero. Inline, because
      // the allowlist gate reads each payload where it is built.
      ...(source === 'export' && rowCount !== undefined && { row_count: rowCount }),
      ...(afterSave && { after_save: true }),
    });
  },

  // Same-tab navigation: useProExport sets location.href in the next statement,
  // and window.umami.track() has no keepalive. See queue.ts.
  // `after_save` as on paywall_view: a checkout begun in a sheet opened from the receipt.
  // Without it the receipt button's views could be counted but its payments could not.
  // A payment slice: report it weekly, without country or day, and as "<10" below ten.
  checkoutStart: (
    locale: string,
    source: ProSheetSource,
    plan: PassPlan,
    rowCount?: number,
    afterSave?: true
  ) => {
    trackNavigating(AnalyticsEvents.CHECKOUT_START, {
      locale,
      source,
      plan,
      // Export path only: the header, the ads link and the lapsed banner open
      // the sheet with no list in hand. Absent, never zero. Inline, because
      // the allowlist gate reads each payload where it is built.
      ...(source === 'export' && rowCount !== undefined && { row_count: rowCount }),
      ...(afterSave && { after_save: true }),
    });
  },
};
