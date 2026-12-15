import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ResultsSkeleton } from '@/components/ResultsSkeleton';

// Layout's <main class="container px-4"> already insets every route by 16px. A page-level
// wrapper that adds its own px-* stacks a second gutter, so content sits further in than
// /results (the owner saw it on /cleanup at 390px).
const hasOwnGutter = (el: Element) => /(^|\s)(px|ps|pe)-\d/.test(el.className);

describe('page wrappers inside Layout add no second gutter', () => {
  it('ResultsSkeleton root matches the loaded /results wrapper', () => {
    const { getByTestId } = render(<ResultsSkeleton />);
    expect(hasOwnGutter(getByTestId('results-skeleton'))).toBe(false);
  });
});
