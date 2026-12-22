import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useLayoutState } from '@/hooks/useLayoutState';

describe('useLayoutState', () => {
  const scrollTo = vi.fn();
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('scrollTo', scrollTo);
    Element.prototype.scrollIntoView = scrollIntoView;
    document.body.innerHTML = '<h2 id="release-history">Release history</h2>';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  it('starts a new page at the top', () => {
    const { rerender } = renderHook(({ path }) => useLayoutState(path), {
      initialProps: { path: '/' },
    });
    scrollTo.mockClear();
    rerender({ path: '/upload' });
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
  });

  it('keeps a link to a section on that section', () => {
    window.location.hash = '#release-history';
    renderHook(() => useLayoutState('/docs/roadmap'));
    expect(scrollIntoView.mock.contexts).toEqual([document.getElementById('release-history')]);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  // Auto ads navigate with #google_vignette, which names nothing on the page.
  it('goes to the top when the fragment names nothing on the page', () => {
    window.location.hash = '#google_vignette';
    renderHook(() => useLayoutState('/upload'));
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(scrollTo).toHaveBeenCalledOnce();
  });
});
