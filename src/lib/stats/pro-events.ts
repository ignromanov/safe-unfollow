import { AnalyticsEvents } from './constants';
import { enqueueEvent } from './queue';
import type { PassPlan, ProPlan } from '@/lib/export/pro-plans';
import type { ExportFormat as ExportFileFormat } from '@/lib/export/types';

/** The page the header's Pro button was pressed on. */
export type ProPage =
  'home' | 'upload' | 'results' | 'cleanup' | 'sample' | 'privacy' | 'terms' | 'other';

/** The grey "soon" rows on the Pro sheet. */
export const SOON_FEATURES = ['suggestions', 'smart_lists', 'date_sort'] as const;
export type SoonFeature = (typeof SOON_FEATURES)[number];

/** Calendar days since the previous Pro visit, bucketed in the browser. */
export type DaysBucket = '0' | '1' | '2-3' | '4-7' | '8-14' | '15-30' | '30+';

/**
 * v1.8 Pro emitters that only lazy chunks call (the Pro sheet, the format
 * chooser, the daily check). Deliberately NOT on `analytics` in `events.ts`:
 * that object is in the entry chunk, held to `perf:budget` — the same reason
 * `filterTelemetry` lives apart. An object so a test can spy on it.
 *
 * All batched: none of them precedes a navigation.
 */
export const proTelemetry = {
  /** A tap on a grey "soon" row — interest in a feature that is not built yet. */
  featureInterest: (feature: SoonFeature) => {
    enqueueEvent(AnalyticsEvents.PRO_FEATURE_INTEREST, { feature });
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
};
