import type { ReactNode } from 'react';

import { useIncompleteNotice } from '@/hooks/useIncompleteNotice';

import { IncompleteExportNotice } from './IncompleteExportNotice';

export interface IncompleteExportGateProps {
  fileHash: string;
  /** Shown while the stored record is read. */
  fallback: ReactNode;
  children: ReactNode;
}

/**
 * Holds a page's results back until the reader has answered the incomplete-list notice.
 * The children are not mounted before that, so neither their events nor Auto ads run.
 */
export function IncompleteExportGate({ fileHash, fallback, children }: IncompleteExportGateProps) {
  const { state, dismiss } = useIncompleteNotice(fileHash);

  if (state === 'reading') return fallback;
  if (state === 'due') return <IncompleteExportNotice onOpenAnyway={dismiss} />;
  return children;
}
