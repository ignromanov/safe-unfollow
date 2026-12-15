import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { AppState } from '@/core/types';
import { useLayoutNavigation } from '@/hooks/useLayoutNavigation';

function at(path: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
  );
  return renderHook(() => useLayoutNavigation(), { wrapper }).result.current.activeScreen;
}

describe('useLayoutNavigation active screen', () => {
  it('keeps the results control lit on the cleanup queue page, in every language', () => {
    expect(at('/results')).toBe(AppState.RESULTS);
    expect(at('/cleanup')).toBe(AppState.RESULTS);
    expect(at('/ru/cleanup')).toBe(AppState.RESULTS);
    expect(at('/upload')).toBe(AppState.UPLOAD);
  });
});
