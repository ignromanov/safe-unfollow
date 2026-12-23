import { AnalyticsEvents } from './constants';
import { enqueueEvent } from './queue';
import type { GuideSource } from '@/hooks/useGuideDialog';

/** The link followed, "I already requested the file", X / Escape / overlay, or the Back button. */
export type GuideCloseVia = 'instagram_app' | 'meta_accounts' | 'requested' | 'dismiss' | 'back';

/**
 * Whole seconds the guide stayed open, rounded down, bucketed in the browser. The first three
 * ranges are those of `paywall_dismiss.open_for`; its `30+` is split here because reading the
 * steps can take longer than that.
 */
type OpenForBucket = '0-2' | '3-9' | '10-29' | '30-59' | '60+';

function openForBucket(openMs: number): OpenForBucket {
  if (openMs < 3_000) return '0-2';
  if (openMs < 10_000) return '3-9';
  if (openMs < 30_000) return '10-29';
  if (openMs < 60_000) return '30-59';
  return '60+';
}

/**
 * Only the lazy guide chunk calls this. Deliberately NOT on `analytics` in `events.ts`: that
 * object is in the entry chunk, held to `perf:budget`, the same reason `proTelemetry` lives apart.
 */
export const guideTelemetry = {
  /**
   * Once per closing, batched like `guide_open`, so closes divide by opens. A page left with the
   * guide open sends nothing: opens minus closes is that remainder, plus lost batches. The payload
   * is closed at these three fields (velum-cdpo, 2026-12-23).
   */
  close: (source: GuideSource, via: GuideCloseVia, openMs: number) => {
    enqueueEvent(AnalyticsEvents.GUIDE_CLOSE, { source, via, open_for: openForBucket(openMs) });
  },
};
