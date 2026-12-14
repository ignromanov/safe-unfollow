import { afterEach, describe, expect, it } from 'vitest';

import { resetAfterSaveOffer, takeAfterSaveOffer } from '@/lib/export/after-save-offer';

describe('after-save-offer', () => {
  afterEach(() => {
    resetAfterSaveOffer();
  });

  it('allows the Pro sheet to open by itself once per page load', () => {
    expect(takeAfterSaveOffer()).toBe(true);
    expect(takeAfterSaveOffer()).toBe(false);
    expect(takeAfterSaveOffer()).toBe(false);
  });

  // In memory on purpose: a stored flag would be one more key the privacy policy names.
  it('writes nothing to the browser', () => {
    localStorage.clear();
    sessionStorage.clear();

    takeAfterSaveOffer();

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
