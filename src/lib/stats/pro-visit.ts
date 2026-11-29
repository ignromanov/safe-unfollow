import { proTelemetry, type DaysBucket } from './pro-events';
import type { ProPlan } from '@/lib/export/pro-plans';

/** When this browser last counted a Pro visit (epoch ms). Never sent anywhere. */
export const PRO_LAST_VISIT_KEY = 'su-pro-last-visit';

/** Set once a visit has been counted; a new visit is a new sessionStorage. */
const VISIT_SENT_KEY = 'su-pro-visit-sent';

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfLocalDay(ms: number): number {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Calendar days between two visits in the reader's own timezone, bucketed.
 * `Math.round` because a day across a DST change is 23 or 25 hours long.
 * No bucket for a first visit or for a previous visit in the future (a clock
 * that ran fast): both measure nothing.
 */
export function bucketDaysSince(prevMs: number | null, nowMs: number): DaysBucket | undefined {
  if (prevMs === null) return undefined;
  const days = Math.round((startOfLocalDay(nowMs) - startOfLocalDay(prevMs)) / DAY_MS);
  if (days < 0) return undefined;
  if (days <= 1) return days === 0 ? '0' : '1';
  if (days <= 3) return '2-3';
  if (days <= 7) return '4-7';
  if (days <= 14) return '8-14';
  if (days <= 30) return '15-30';
  return '30+';
}

function readLastVisit(): number | null {
  const raw = localStorage.getItem(PRO_LAST_VISIT_KEY);
  if (raw === null || raw.trim() === '') return null;
  const ms = Number(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Counts this visit of a Pro browser once: `pro_visit` with the plan and the
 * bucketed gap since the previous visit. The gap is computed here so only the
 * bucket leaves the browser — never a date. If storage refuses, nothing is
 * sent: without the per-visit flag "once a visit" cannot be promised, and an
 * inflated return rate is worse than a missing one.
 */
export function recordProVisit(plan: ProPlan): void {
  let bucket: DaysBucket | undefined;
  try {
    if (sessionStorage.getItem(VISIT_SENT_KEY) !== null) return;
    sessionStorage.setItem(VISIT_SENT_KEY, '1');
    const now = Date.now();
    bucket = bucketDaysSince(readLastVisit(), now);
    localStorage.setItem(PRO_LAST_VISIT_KEY, String(now));
  } catch {
    return;
  }
  if (bucket === undefined) proTelemetry.visit(plan);
  else proTelemetry.visit(plan, bucket);
}
