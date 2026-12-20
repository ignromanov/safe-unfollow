import { useCallback, useEffect, useState } from 'react';

import { analytics } from '@/lib/analytics';
import {
  FORGOTTEN_EVENT,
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
  /** Grows each time the block is called up, also when it is on the page already. */
  calls: number;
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
  const [calls, setCalls] = useState(0);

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

  const showWaiting = useCallback(() => {
    setBlock('waiting');
    setCalls(n => n + 1);
  }, []);

  const confirm = useCallback(
    (source: RequestSource) => {
      dismissQuestion();
      rememberRequest();
      showWaiting();
      analytics.guideRequested(source);
    },
    [dismissQuestion, showWaiting]
  );

  // "Hide" here, "Clear Data" in the header and a file read all end in forgetRequest().
  useEffect(() => {
    const reset = () => {
      setIsAsking(false);
      setBlock('none');
    };
    window.addEventListener(FORGOTTEN_EVENT, reset);
    return () => window.removeEventListener(FORGOTTEN_EVENT, reset);
  }, []);

  return {
    isAsking,
    block,
    calls,
    ask,
    dismissQuestion,
    confirm,
    showWaiting,
    hide: forgetRequest,
  };
}
