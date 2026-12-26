import { estimateRowHeight } from '@/components/account-row-geometry';

describe('estimateRowHeight', () => {
  it.each([
    [false, 72],
    [true, 76],
  ])('desktop=%s → %i', (desktop, height) => {
    expect(estimateRowHeight({ desktop })).toBe(height);
  });
});
