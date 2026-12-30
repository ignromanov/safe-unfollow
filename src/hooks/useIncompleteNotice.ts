import { useCallback, useEffect, useState } from 'react';

import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';

type NoticeState = 'reading' | 'due' | 'none';

/**
 * Whether the reader still has to answer the incomplete-list notice for this file (GH#327).
 * A failed read answers `none`: a notice nobody can confirm must not stand before the results.
 */
export function useIncompleteNotice(fileHash: string): {
  state: NoticeState;
  dismiss: () => void;
} {
  const [state, setState] = useState<NoticeState>('reading');

  useEffect(() => {
    let isCurrent = true;
    setState('reading');
    indexedDBService
      .getFileMetadata(fileHash)
      .then(record => {
        if (isCurrent) setState(record?.incompleteNotice === 'pending' ? 'due' : 'none');
      })
      .catch(() => {
        if (isCurrent) setState('none');
      });
    return () => {
      isCurrent = false;
    };
  }, [fileHash]);

  const dismiss = useCallback(() => {
    setState('none');
    // Unsaved, the answer holds for this visit and the notice is asked again on the next.
    indexedDBService.dismissIncompleteNotice(fileHash).catch(() => {});
  }, [fileHash]);

  return { state, dismiss };
}
