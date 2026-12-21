import 'fake-indexeddb/auto';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useInstagramData } from '@/hooks/useInstagramData';
import { hasRequest, rememberRequest, setAsked, wasAsked } from '@/lib/export-request';
import { useAppStore } from '@/lib/store';

// No Worker: the hook would start the real one, and it outlives a test this short.
vi.stubGlobal('Worker', undefined);

// The real hooks end to end: cancelling an upload runs the same handleClearData as the header's
// "Clear Data", and only the header may erase the request (velum-cdpo, 2026-12-20).
describe('useInstagramData: cancelling an upload', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('keeps the export request and the open question', async () => {
    rememberRequest();
    setAsked(true);
    useAppStore.getState().setUploadInfo({ uploadStatus: 'loading', currentFileName: 'a.zip' });
    const { result } = renderHook(() => useInstagramData());

    act(() => result.current.handleClearData());
    // The clear has run to its end once the store is empty again.
    await vi.waitFor(() => expect(useAppStore.getState().currentFileName).toBeNull());

    expect(hasRequest()).toBe(true);
    expect(wasAsked()).toBe(true);
  });
});
