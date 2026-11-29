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

    scheduleProRevalidation(() => Promise.resolve({ revalidateIfDue }));

    await vi.waitFor(() => expect(revalidateIfDue).toHaveBeenCalledTimes(1));
  });

  it('swallows a failed chunk load', async () => {
    storeLicense(KEY, INSTANCE, 'month');

    expect(() => scheduleProRevalidation(() => Promise.reject(new Error('chunk')))).not.toThrow();
    // No unhandled rejection: vitest fails the run on one.
    await new Promise(resolve => setTimeout(resolve, 0));
  });
});
