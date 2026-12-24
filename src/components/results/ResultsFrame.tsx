import type { ReactNode } from 'react';
import { RESULTS_COLUMNS, RESULTS_RAIL, RESULTS_SIDEBAR, RESULTS_TOP } from './layout-class';

export interface ResultsFrameProps {
  sidebar: ReactNode;
  rail: ReactNode;
  heading: ReactNode;
  /** The heading has the focus and is read from there: its live region stays silent. */
  headingFocused?: boolean;
  /** Under the heading, outside its live region. */
  belowHeading?: ReactNode;
  actions: ReactNode;
  /** The search row, the list and what follows it. */
  children: ReactNode;
  testId?: string;
}

/**
 * The boxes of the results page, for the skeleton and the loaded page alike. Both render it in the
 * same place, so React keeps its elements across the swap: the live region is already there when
 * the first heading arrives, and a screen reader announces only changes inside a region it knows.
 */
export function ResultsFrame({
  sidebar,
  rail,
  heading,
  headingFocused = false,
  belowHeading,
  actions,
  children,
  testId,
}: ResultsFrameProps) {
  return (
    <div data-testid={testId} className={RESULTS_COLUMNS}>
      <div className={RESULTS_SIDEBAR}>{sidebar}</div>
      <div className="flex min-w-0 flex-col">
        <div className={RESULTS_RAIL}>{rail}</div>
        <div className={RESULTS_TOP}>
          <div className="min-w-0">
            <div aria-live={headingFocused ? 'off' : 'polite'}>{heading}</div>
            {belowHeading}
          </div>
          {actions}
        </div>
        {children}
      </div>
    </div>
  );
}
