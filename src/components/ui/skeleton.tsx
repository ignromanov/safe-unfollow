import { useCallback } from 'react';

import { cn } from '@/lib/utils';

/** One period of the loading wave; the `skeleton` utility in styles.css runs at this rate. */
export const SKELETON_WAVE_MS = 1600;

interface SkeletonProps {
  className?: string;
  /** Highlight only, over content that is still on screen (a refilter's old rows). */
  veil?: boolean;
  'data-testid'?: string;
}

/**
 * A placeholder block for data that has not arrived. Sized only by the caller's classes.
 *
 * Every block runs the same keyframe, phase-locked to one clock: a negative animation-delay
 * taken from performance.now() puts a block mounted late at the same point of the cycle as one
 * mounted early, and --sk-x shifts the gradient by the block's own x offset, so the highlight
 * crosses all blocks as one sweep. background-attachment: fixed would do this for free, but iOS
 * Safari ignores it.
 *
 * Both values are written from the ref on mount, never rendered: the prerendered /results page
 * hydrates this markup, and a clock value computed on the server would mismatch the client.
 */
export function Skeleton({ className, veil, 'data-testid': testId }: SkeletonProps) {
  const ref = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    node.style.animationDelay = `-${Math.round(performance.now() % SKELETON_WAVE_MS)}ms`;
    node.style.setProperty('--sk-x', `${Math.round(node.getBoundingClientRect().left)}px`);
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-skeleton=""
      data-veil={veil ? '' : undefined}
      data-testid={testId}
      className={cn('skeleton rounded-md', className)}
    />
  );
}
