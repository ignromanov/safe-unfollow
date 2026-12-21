import { useCallback, useEffect, useState } from 'react';

import { analytics } from '@/lib/analytics';
import {
  FORGOTTEN_EVENT,
  REQUESTED_CLASS,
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
  /**
   * Storage has been read. False in the prerendered pass and the first client render, where
   * `block` is `none` without knowing: until then the mark on `<html>` decides what shows.
   */
  isResolved: boolean;
  /** Grows each time the block is called up, also when it is on the page already. */
  calls: number;
  /** A link to Meta was tapped. */
  ask(): void;
  /** Closed or answered "not yet". The block stays as it was. */
  dismissQuestion(): void;
  confirm(source: RequestSource): void;
  /** An old `?step=8` link: shows the block, records nothing. */
  showWaiting(): void;
}

export function useExportRequest(): ExportRequestFlow {
  const [isAsking, setIsAsking] = useState(false);
  const [block, setBlock] = useState<ExportRequestFlow['block']>('none');
  const [calls, setCalls] = useState(0);
  const [isResolved, setIsResolved] = useState(false);

  // In an effect, not in the initial state: /upload is prerendered, and the first render has to
  // match that HTML.
  useEffect(() => {
    if (wasAsked()) setIsAsking(true);
    if (hasRequest()) setBlock('returned');
    setIsResolved(true);
  }, []);

  // Not before storage is read: `block` is `none` then by default, and clearing the head
  // script's mark on that would flash the fresh panel at a returner.
  useEffect(() => {
    if (!isResolved) return;
    document.documentElement.classList.toggle(REQUESTED_CLASS, block !== 'none');
  }, [isResolved, block]);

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

  // "Clear Data" in the header and a file read both end in forgetRequest().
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
    isResolved,
    calls,
    ask,
    dismissQuestion,
    confirm,
    showWaiting,
  };
}
