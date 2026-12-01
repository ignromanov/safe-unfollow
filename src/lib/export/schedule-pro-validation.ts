/**
 * Entry-chunk side of the daily license check: decides whether to load
 * `pro-validation` at all. Without a stored license nothing is fetched, which
 * is what keeps the check off every free reader's network and entry budget.
 */

import { getStoredLicense } from './unlock';

type ProValidationModule = {
  revalidateIfDue: () => Promise<void>;
  trackProVisitIfActive: () => void;
};

/**
 * `load` exists so a test can see that `import()` was never called — the
 * zero-bytes claim is otherwise unobservable. A failed chunk load is dropped:
 * the check is background work, and the 7-day grace covers a missed visit.
 */
export function scheduleProRevalidation(
  load: () => Promise<ProValidationModule> = () => import('./pro-validation')
): void {
  if (getStoredLicense() === null) return;
  load()
    .then(module =>
      // A check that threw touched no license, so the visit still counts.
      module
        .revalidateIfDue()
        .catch(() => {})
        .then(() => module.trackProVisitIfActive())
    )
    .catch(() => {});
}
