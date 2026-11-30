/**
 * Daily background re-validation of a stored license (v1.8 task 03).
 *
 * Its own dynamic chunk: Layout loads it on every page, but only when a license
 * is stored (`schedule-pro-validation.ts`), so a reader who never bought
 * anything downloads none of it. It used to live in `useProExport`, which is
 * mounted only on /results — so an expired pass stayed Pro on / and /upload.
 */

import { validateLicense } from './license';
import {
  clearLicense,
  getProPlan,
  getStoredLicense,
  isExportFeatureEnabled,
  isStillStoredLicense,
  markValidatedThisSession,
  needsDailyValidation,
  recordValidationSuccess,
} from './unlock';
import { analytics } from '@/lib/stats';
import { forgetProVisit, recordProVisit } from '@/lib/stats/pro-visit';

/**
 * Validates at most once per session, and only when `validatedAt` is a day old
 * or missing (a pre-v1.8 record). Fails open: only an explicit negative from
 * Dodo ends the license, so a network problem leaves the 7-day grace running.
 */
export async function revalidateIfDue(): Promise<void> {
  if (!isExportFeatureEnabled() || !needsDailyValidation()) return;
  const license = getStoredLicense();
  if (!license) return;

  const result = await validateLicense(license.key, license.instanceId);
  if (!isStillStoredLicense(license)) {
    // Replaced while validating: the verdict is about a key this browser no longer holds.
  } else if (result.ok) {
    recordValidationSuccess();
  } else if (
    result.reason === 'invalid' ||
    result.reason === 'disabled' ||
    result.reason === 'not_found'
  ) {
    clearLicense();
    forgetProVisit();
    analytics.licenseRevoked();
  }
  markValidatedThisSession();
}

/**
 * Counts this visit when the browser is Pro (v1.8 · 09, `pro_visit`). Run
 * after `revalidateIfDue` settles, so a key the check just ended is not a
 * Pro visit. Not tied to the daily check itself: that runs once in 24 hours,
 * while this runs on every Pro page load and `recordProVisit` decides whether
 * the load starts a new visit (30 minutes without one).
 */
export function trackProVisitIfActive(): void {
  const plan = getProPlan();
  if (plan !== null) recordProVisit(plan);
}
