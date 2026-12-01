import { beforeEach, describe, expect, it, vi } from 'vitest';

import { scheduleProRevalidation } from '@/lib/export/schedule-pro-validation';
import { resetUnlockCache, storeLicense } from '@/lib/export/unlock';

describe('export/schedule-pro-validation', () => {
  const KEY = '38b1460a-5104-4067-a91d-77b872934d51';
  const INSTANCE = 'f90ec370-fd83-46a5-8bbd-44a241e78665';

  beforeEach(() => {
    localStorage.clear();
    resetUnlockCache();
  });

  // The whole point of the split: a reader who never bought anything
  // downloads none of the validation code.
  it('loads nothing when no license is stored', () => {
    const load = vi.fn();

    scheduleProRevalidation(load);

    expect(load).not.toHaveBeenCalled();
  });

  it('loads the validation chunk and runs it when a license is stored', async () => {
    storeLicense(KEY, INSTANCE, 'month');
    const revalidateIfDue = vi.fn().mockResolvedValue(undefined);
    const trackProVisitIfActive = vi.fn();

    scheduleProRevalidation(() => Promise.resolve({ revalidateIfDue, trackProVisitIfActive }));

    await vi.waitFor(() => expect(revalidateIfDue).toHaveBeenCalledTimes(1));
  });

  // After, not alongside: a key the check just ended must not count as a Pro visit.
  it('counts the visit only once the daily check has settled', async () => {
    storeLicense(KEY, INSTANCE, 'month');
    const order: string[] = [];
    let settle: () => void = () => {};
    const revalidateIfDue = vi.fn(
      () =>
        new Promise<void>(resolve => {
          settle = () => {
            order.push('revalidated');
            resolve();
          };
        })
    );
    const trackProVisitIfActive = vi.fn(() => order.push('visit'));

    scheduleProRevalidation(() => Promise.resolve({ revalidateIfDue, trackProVisitIfActive }));
    await vi.waitFor(() => expect(revalidateIfDue).toHaveBeenCalled());
    expect(trackProVisitIfActive).not.toHaveBeenCalled();

    settle();

    await vi.waitFor(() => expect(order).toEqual(['revalidated', 'visit']));
  });

  // A check that threw (network, a bug) touched no license, so the reader is
  // still Pro on this visit.
  it('still counts the visit when the daily check threw', async () => {
    storeLicense(KEY, INSTANCE, 'month');
    const revalidateIfDue = vi.fn().mockRejectedValue(new Error('network'));
    const trackProVisitIfActive = vi.fn();

    scheduleProRevalidation(() => Promise.resolve({ revalidateIfDue, trackProVisitIfActive }));

    await vi.waitFor(() => expect(trackProVisitIfActive).toHaveBeenCalledTimes(1));
  });

  it('swallows a failed chunk load', async () => {
    storeLicense(KEY, INSTANCE, 'month');

    expect(() => scheduleProRevalidation(() => Promise.reject(new Error('chunk')))).not.toThrow();
    // No unhandled rejection: vitest fails the run on one.
    await new Promise(resolve => setTimeout(resolve, 0));
  });
});
