import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';

/**
 * The shell every caveat on `/results` and `/cleanup` is rendered in.
 *
 * There are two of them — `FollowRequestsCaveat` (GH#41) and
 * `TruncatedFileCaveat` — and they said the same thing about themselves twice:
 * the same amber palette across four `className` strings, the same warning
 * icon, and the same `role="status"`.
 *
 * That last one is why this file exists, rather than the line count. `role`
 * is an accessibility decision, not styling: the `Alert` primitive defaults to
 * `role="alert"`, and both caveats deliberately override it because they are
 * inserted after paint, once the stored flag resolves, and an assertive live
 * region interrupts a screen reader mid-announcement to say something
 * advisory. Held in two places, that reasoning was also *written out* in two
 * places, and the next person to revisit it would have changed one.
 *
 * A caveat therefore supplies only what differs — its own two strings — and
 * decides for itself whether it has anything to say at all.
 *
 * `details` is what the reader opens by hand. It sits outside the live region,
 * which would otherwise read the whole notice again on the press.
 */
export function CaveatAlert({
  title,
  body,
  details,
  className,
}: {
  title: ReactNode;
  body: ReactNode;
  details?: ReactNode;
  className?: string;
}) {
  const announced = (
    <>
      <AlertTitle className="text-amber-800 dark:text-amber-200 line-clamp-none">
        {title}
      </AlertTitle>
      <AlertDescription className="block text-amber-700 dark:text-amber-300">
        {body}
      </AlertDescription>
    </>
  );

  return (
    <Alert
      role={details ? undefined : 'status'}
      className={cn(
        'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/50',
        className
      )}
    >
      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      {details ? (
        <>
          <div role="status" className="col-start-2 flex flex-col gap-0.5">
            {announced}
          </div>
          <AlertDescription className="block text-amber-700 dark:text-amber-300">
            {details}
          </AlertDescription>
        </>
      ) : (
        announced
      )}
    </Alert>
  );
}
