import { proTelemetry, type DaysBucket } from './pro-events';
import type { ProPlan } from '@/lib/export/pro-plans';

/** When this browser last loaded a page as Pro (epoch ms). Never sent anywhere. */
export const PRO_LAST_VISIT_KEY = 'su-pro-last-visit';

/**
 * A visit ends after this long without a Pro page load — Umami's own session
 * rule. Not a tab's sessionStorage: phones keep tabs alive for days, so a
 * tab-lifetime visit would miss the reader who returns to the same open tab,
 * and would count two tabs of one sitting twice.
 */
const VISIT_GAP_MS = 30 * 60 * 1000;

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

/** Drops the visit clock once Pro ends here (velum-cdpo В2 §2): it describes a Pro browser only. */
export function forgetProVisit(): void {
  try {
    localStorage.removeItem(PRO_LAST_VISIT_KEY);
  } catch {
    // Storage refused: nothing was readable to send either.
  }
}

function readLastVisit(): number | null {
  const raw = localStorage.getItem(PRO_LAST_VISIT_KEY);
  if (raw === null || raw.trim() === '') return null;
  const ms = Number(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Called on every Pro page load; sends `pro_visit` when this load starts a new
 * visit (none in the last 30 minutes), with the bucketed gap since the previous
 * one. The gap is computed here so only the bucket leaves the browser — never a
 * date. If storage refuses, nothing is sent: without the timestamp "once a
 * visit" cannot be promised, and an inflated return rate is worse than a
 * missing one.
 */
export function recordProVisit(plan: ProPlan): void {
  let previous: number | null;
  const now = Date.now();
  try {
    previous = readLastVisit();
    localStorage.setItem(PRO_LAST_VISIT_KEY, String(now));
  } catch {
    return;
  }
  if (previous !== null && now - previous >= 0 && now - previous < VISIT_GAP_MS) return;
  const bucket = bucketDaysSince(previous, now);
  if (bucket === undefined) proTelemetry.visit(plan);
  else proTelemetry.visit(plan, bucket);
}
