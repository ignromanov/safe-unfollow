import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const upload = vi.hoisted(() => ({ handleZipUpload: vi.fn(), clear: vi.fn() }));
vi.mock('@/hooks/useFileUpload', () => ({
  useFileUpload: () => ({ handleZipUpload: upload.handleZipUpload, abortUpload: vi.fn() }),
}));
vi.mock('@/hooks/useDataManagement', () => ({
  useDataManagement: () => ({ handleClearData: upload.clear }),
}));

import { useInstagramData } from '@/hooks/useInstagramData';
import { useAppStore } from '@/lib/store';

const OPEN = {
  currentFileName: 'short.zip',
  uploadStatus: 'success' as const,
  fileSize: 10,
  uploadDate: new Date('2026-12-30'),
  fileHash: 'short-hash',
  accountCount: 294,
};
const NEW_FILE = new File(['x'], 'full.zip');
const start = () =>
  useAppStore.getState().setUploadInfo({ currentFileName: 'full.zip', uploadStatus: 'loading' });
const fail = () =>
  useAppStore.getState().setUploadInfo({
    uploadStatus: 'error',
    uploadError: 'not a zip',
    parseWarnings: [{ code: 'NOT_ZIP', message: 'not a zip', severity: 'error' }],
  });

function expectShortFileOpen() {
  expect(useAppStore.getState()).toMatchObject({
    currentFileName: 'short.zip',
    uploadStatus: 'success',
    fileMetadata: { fileHash: 'short-hash', accountCount: 294 },
    parseWarnings: [],
  });
}

/** GH#327: a new file may be uploaded while a short one is open. */
describe('useInstagramData with a file already open', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAppStore.getState().clearData();
  });

  it('cancelling the new upload puts the open file back and deletes nothing', () => {
    useAppStore.getState().setUploadInfo(OPEN);
    upload.handleZipUpload.mockImplementation(start);
    const { result } = renderHook(() => useInstagramData());

    act(() => void result.current.handleZipUpload(NEW_FILE));
    act(() => result.current.handleClearData());

    expect(upload.clear).not.toHaveBeenCalled();
    expectShortFileOpen();
  });

  it('still does after a first attempt failed and dropped the metadata', () => {
    useAppStore.getState().setUploadInfo(OPEN);
    const { result } = renderHook(() => useInstagramData());

    upload.handleZipUpload.mockImplementation(fail);
    act(() => void result.current.handleZipUpload(NEW_FILE));
    expect(useAppStore.getState().fileMetadata).toBeNull();
    upload.handleZipUpload.mockImplementation(start);
    act(() => void result.current.handleZipUpload(NEW_FILE));
    act(() => result.current.handleClearData());

    expect(upload.clear).not.toHaveBeenCalled();
    expectShortFileOpen();
  });

  it('leaving the page after a failed upload puts the open file back', () => {
    useAppStore.getState().setUploadInfo(OPEN);
    upload.handleZipUpload.mockImplementation(fail);
    const { result, unmount } = renderHook(() => useInstagramData());

    act(() => void result.current.handleZipUpload(NEW_FILE));
    act(() => unmount());

    expectShortFileOpen();
  });

  it('cancelling a first upload still clears what it left', () => {
    upload.handleZipUpload.mockImplementation(start);
    const { result } = renderHook(() => useInstagramData());

    act(() => void result.current.handleZipUpload(NEW_FILE));
    act(() => result.current.handleClearData());

    expect(upload.clear).toHaveBeenCalledOnce();
  });
});
