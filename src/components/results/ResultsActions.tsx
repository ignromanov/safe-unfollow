import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CLEANUP_PATH } from '@/components/cleanup/cleanup-copy';
import type { ResultsExportControlsProps } from '@/components/export/ResultsExportControls';
import { PrefixedLink } from '@/components/PrefixedLink';
import { buttonVariants } from '@/components/ui/button';
import { namesTruncatedFile, type RelationshipSkew } from '@/core/types';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';
import { cn } from '@/lib/utils';
import { ACTION_CLASS } from './action-class';
import type { CleanupEntry } from './cleanup-entry';
import type { ListId } from './list-visuals';

type ExportLook = Required<Pick<ResultsExportControlsProps, 'variant' | 'fullWidth'>>;

/**
 * "Start cleanup" and "Export" under the heading, one of them filled at most. The row decides how
 * Export looks and hands that to `renderExport`.
 */
export function ResultsActions({
  openList,
  readyMade = null,
  truncated,
  cleanup,
  renderExport,
}: {
  openList: ListId | null;
  /** The open part of `openList`. */
  readyMade?: ReadyMadeId | null;
  truncated: RelationshipSkew;
  cleanup: CleanupEntry;
  renderExport: (look: ExportLook) => ReactNode;
}) {
  const { t } = useTranslation('results');
  // The queue holds everyone who does not follow back, the oldest follows first. On another part
  // of that list it would start with people who are not on screen.
  const startsHere = readyMade === null || readyMade === 'notBackOver3y';
  const entry = openList === 'notFollowingBack' && startsHere ? cleanup : null;
  const loading = entry === 'loading';
  const queue = entry !== 'loading' && entry?.queueTotal ? entry : null;
  // While loading, Export already looks as it will beside the button that is coming.
  const cleanupLeads =
    (loading || (queue !== null && !queue.allReviewed)) && !namesTruncatedFile(truncated);

  return (
    // Columns for as many buttons as there are: one fills the row, two halve it.
    <div className="grid auto-cols-fr grid-flow-col gap-2 lg:flex">
      {loading && (
        // Holds the button's place, so Export does not start full width and then shrink.
        <span
          aria-hidden="true"
          data-slot="cleanup-place"
          className={cn(buttonVariants(), ACTION_CLASS, 'invisible')}
        >
          {t('cleanup.start.open')}
        </span>
      )}
      {queue && (
        <PrefixedLink
          to={CLEANUP_PATH}
          // Safe on `onClick`: this row never ships in prerendered HTML, so no press predates React.
          onClick={() => cleanupTelemetry.queueOpen('list_header')}
          className={cn(
            buttonVariants({ variant: cleanupLeads ? 'default' : 'outline' }),
            ACTION_CLASS,
            'no-underline'
          )}
        >
          {t(queue.processed > 0 ? 'cleanup.start.continue' : 'cleanup.start.open')}
        </PrefixedLink>
      )}
      {renderExport({ variant: cleanupLeads ? 'outline' : 'default', fullWidth: true })}
    </div>
  );
}
