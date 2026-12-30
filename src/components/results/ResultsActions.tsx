import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CLEANUP_PATH } from '@/components/cleanup/cleanup-copy';
import type { ResultsExportControlsProps } from '@/components/export/ResultsExportControls';
import { PrefixedLink } from '@/components/PrefixedLink';
import { buttonVariants } from '@/components/ui/button';
import { namesTruncatedFile, type RelationshipSkew } from '@/core/types';
import { writeCleanupList } from '@/lib/cleanup/open-list';
import { queueListOf } from '@/lib/cleanup/queue-lists';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';
import { cn } from '@/lib/utils';
import { ACTION_CLASS } from './action-class';
import type { CleanupEntry } from './cleanup-entry';
import type { ListId } from './list-visuals';

const START_LABELS = {
  cleanup: { open: 'cleanup.start.open', continue: 'cleanup.start.continue' },
  oneByOne: { open: 'cleanup.queue.startButton', continue: 'cleanup.start.continueOneByOne' },
} as const;

type ExportLook = Required<Pick<ResultsExportControlsProps, 'variant' | 'fullWidth'>>;

/**
 * The way into the queue and "Export" under the heading, one of them filled at most. The row
 * decides how Export looks and hands that to `renderExport`.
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
  // Of the main lists only this one has a queue; every ready-made list has its own.
  const hasQueue = readyMade !== null || openList === 'notFollowingBack';
  const entry = hasQueue ? cleanup : null;
  const { start } = queueListOf(readyMade);
  const labels = START_LABELS[start];
  const loading = entry === 'loading';
  const queue = entry !== 'loading' && entry?.queueTotal ? entry : null;
  // While loading, Export already looks as it will beside the button that is coming.
  const cleanupLeads =
    start === 'cleanup' &&
    (loading || (queue !== null && !queue.allReviewed)) &&
    !namesTruncatedFile(truncated);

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
          {t(labels.open)}
        </span>
      )}
      {queue && (
        <PrefixedLink
          to={CLEANUP_PATH}
          // Safe on `onClick`: this row never ships in prerendered HTML, so no press predates React.
          onClick={() => {
            writeCleanupList(readyMade);
            cleanupTelemetry.queueOpen('list_header', readyMade ?? undefined);
          }}
          className={cn(
            buttonVariants({ variant: cleanupLeads ? 'default' : 'outline' }),
            ACTION_CLASS,
            'no-underline'
          )}
        >
          {t(queue.processed > 0 ? labels.continue : labels.open)}
        </PrefixedLink>
      )}
      {renderExport({ variant: cleanupLeads ? 'outline' : 'default', fullWidth: true })}
    </div>
  );
}
