import { useCallback, useEffect, useState } from 'react';

import { analytics } from '@/lib/analytics';
import {
  forgetRequest,
  hasRequest,
  rememberRequest,
  setAsked,
  wasAsked,
} from '@/lib/export-request';
import type { RequestSource } from '@/lib/stats/constants';

export interface ExportRequestFlow {
  /** "Did you request the file?" is open. */
  isAsking: boolean;
  /** `returned`: the record was already here when the page opened, so the file may be ready. */
  block: 'none' | 'waiting' | 'returned';
  /** A link to Meta was tapped. */
  ask(): void;
  /** Closed or answered "not yet". The block stays as it was. */
  dismissQuestion(): void;
  confirm(source: RequestSource): void;
  /** An old `?step=8` link: shows the block, records nothing. */
  showWaiting(): void;
  hide(): void;
}

export function useExportRequest(): ExportRequestFlow {
  const [isAsking, setIsAsking] = useState(false);
  const [block, setBlock] = useState<ExportRequestFlow['block']>('none');

  // In an effect, not in the initial state: /upload is prerendered, and the first render has to
  // match that HTML.
  useEffect(() => {
    if (wasAsked()) setIsAsking(true);
    if (hasRequest()) setBlock('returned');
  }, []);

  const ask = useCallback(() => {
    setAsked(true);
    setIsAsking(true);
  }, []);

  const dismissQuestion = useCallback(() => {
    setAsked(false);
    setIsAsking(false);
  }, []);

  const confirm = useCallback(
    (source: RequestSource) => {
      dismissQuestion();
      rememberRequest();
      setBlock('waiting');
      analytics.guideRequested(source);
    },
    [dismissQuestion]
  );

  const showWaiting = useCallback(() => setBlock('waiting'), []);

  const hide = useCallback(() => {
    forgetRequest();
    setBlock('none');
  }, []);

  return { isAsking, block, ask, dismissQuestion, confirm, showWaiting, hide };
}
