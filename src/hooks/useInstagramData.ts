import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { useFileUpload } from './useFileUpload';
import { useDataManagement } from './useDataManagement';
import { createUploadState } from '@/core/types';
import type { FileMetadata } from '@/core/types';

export function useInstagramData() {
  // Get data from store
  const currentFileName = useAppStore(s => s.currentFileName);
  const uploadStatus = useAppStore(s => s.uploadStatus);
  const uploadError = useAppStore(s => s.uploadError);
  const fileMetadata = useAppStore(s => s.fileMetadata);
  const parseWarnings = useAppStore(s => s.parseWarnings);
  const setUploadInfo = useAppStore(s => s.setUploadInfo);

  // Use specialized hooks
  const { handleZipUpload, abortUpload, uploadProgress, processedCount, totalCount } =
    useFileUpload();
  const { handleClearData } = useDataManagement();

  // Memoized upload state with discriminated union
  const uploadState = useMemo(
    () => createUploadState(uploadStatus, currentFileName, uploadError),
    [uploadStatus, uploadError, currentFileName]
  );

  // The file that was open when a new one was picked. A ref, because the store drops
  // `fileMetadata` when a parse fails, and a second attempt may still be cancelled after that.
  const openFileRef = useRef<FileMetadata | null>(null);
  const handleUpload = (file: File) => {
    openFileRef.current = fileMetadata ?? openFileRef.current;
    return handleZipUpload(file);
  };

  /** Puts the earlier file back; its accounts and the cleanup marks never left IndexedDB. */
  const reopenFile = useCallback((): boolean => {
    const file = openFileRef.current;
    if (!file?.fileHash) return false;
    setUploadInfo({
      currentFileName: file.name,
      uploadStatus: 'success',
      fileSize: file.size,
      uploadDate: file.uploadDate,
      fileHash: file.fileHash,
      accountCount: file.accountCount,
      parseWarnings: [],
    });
    return true;
  }, [setUploadInfo]);

  // Leaving after a failed or unfinished read of a new file must not lose the earlier one.
  useEffect(
    () => () => {
      if (!openFileRef.current) return;
      const { uploadStatus: status } = useAppStore.getState();
      if (status === 'error' || status === 'loading') reopenFile();
    },
    [reopenFile]
  );

  // Cancels an upload. With no earlier file open it also clears what the read left behind;
  // with one, clearing would delete that file and the cleanup marks, so it is put back instead.
  const handleClearDataWithCache = () => {
    if (uploadStatus === 'loading') {
      abortUpload();
      if (reopenFile()) return;
    }
    void handleClearData();
  };

  return {
    uploadState,
    handleZipUpload: handleUpload,
    handleClearData: handleClearDataWithCache,
    fileMetadata,
    parseWarnings,
    uploadProgress,
    processedCount,
    totalCount,
  };
}
