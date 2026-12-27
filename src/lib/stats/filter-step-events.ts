import { AnalyticsEvents } from './constants';
import type { FilterAnomalyKind } from './constants';
import type { FilterStep } from './filter-session';
import type { ListOrder } from '@/hooks/useListOrder';
import { enqueueEvent } from './queue';

/**
 * `filter_step`, `filter_anomaly`, `filter_hints_toggle` and `results_sort` emitters.
 *
 * Deliberately NOT on the `analytics` object in `events.ts`: that object is in
 * the entry chunk, which is held to a byte budget (`perf:budget`), and these
 * are only ever called from the results route. On `analytics` they cost the
 * entry 100 bytes over budget for code no other route runs.
 *
 * An object rather than two bare exports so a test can spy on it.
 */
export const filterTelemetry = {
  /**
   * One row per action on the filter surface, plus step 0 at arrival.
   * Unsampled and batched; `useFilterSteps` flushes on the way out itself.
   *
   * An unresolved step carries `resolved: false` and NO `result_count` or
   * `search_active`: it was overtaken, or the page left, before its list
   * resolved. Absent, never zero (`plans/2026-11-13-filter-analytics` §5.1).
   */
  step: (step: FilterStep, totalCount: number) => {
    enqueueEvent(AnalyticsEvents.FILTER_STEP, {
      filter_session_id: step.sessionId,
      step: step.step,
      badge: step.badge,
      action: step.action,
      source: step.source,
      combination: step.combination,
      total_count: totalCount,
      resolved: step.result !== undefined,
      ...(step.result && {
        result_count: step.result.count,
        search_active: step.result.searchActive,
      }),
      ...(step.predictedCount !== undefined && { predicted_count: step.predictedCount }),
      ...(step.replaced !== undefined && { replaced: step.replaced }),
      ...(step.readyMade !== undefined && { ready_made: step.readyMade }),
    });
  },

  /**
   * Two computations of one set disagreed, or the filter threw. Strict
   * equality is the invariant; see the plan's §5.2 before widening anything.
   */
  anomaly: (
    anomaly: { kind: FilterAnomalyKind; step: FilterStep; expected?: number; actual: number },
    totalCount: number
  ) => {
    enqueueEvent(AnalyticsEvents.FILTER_ANOMALY, {
      kind: anomaly.kind,
      filter_session_id: anomaly.step.sessionId,
      step: anomaly.step.step,
      combination: anomaly.step.combination,
      ...(anomaly.expected !== undefined && { expected: anomaly.expected }),
      actual: anomaly.actual,
      total_count: totalCount,
    });
  },

  /**
   * One row per press of the explanations toggle; `visible` is the state it led
   * to. Not a filter action, so it neither touches the filtering session nor
   * takes a step number. A choice remembered from an earlier visit sends nothing.
   */
  hintsToggle: (sessionId: string, visible: boolean) => {
    enqueueEvent(AnalyticsEvents.FILTER_HINTS_TOGGLE, {
      filter_session_id: sessionId,
      visible,
    });
  },

  /**
   * One row per order the reader picked, sent once the list is in it. The order is one of four
   * fixed words and the only field: no date, count or position of anything in the list
   * (velum-cdpo, 2026-12-23).
   */
  sort: (order: ListOrder) => {
    enqueueEvent(AnalyticsEvents.RESULTS_SORT, { order });
  },
};
