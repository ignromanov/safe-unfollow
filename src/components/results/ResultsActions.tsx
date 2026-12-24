import { cloneElement, isValidElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CLEANUP_PATH } from '@/components/cleanup/cleanup-copy';
import type { ResultsExportControlsProps } from '@/components/export/ResultsExportControls';
import { PrefixedLink } from '@/components/PrefixedLink';
import { buttonVariants } from '@/components/ui/button';
import { namesTruncatedFile, type RelationshipSkew } from '@/core/types';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';
import { cn } from '@/lib/utils';
import { ACTION_CLASS } from './action-class';
import type { ListId } from './list-visuals';

type ExportLook = Pick<ResultsExportControlsProps, 'variant' | 'fullWidth'>;

/**
 * "Start cleanup" and "Export" under the heading, one of them filled at most. The row decides how
 * Export looks, so `exportControls` has to be the controls element itself, not a wrapper.
 */
export function ResultsActions({
  openList,
  truncated,
  cleanup,
  exportControls,
}: {
  openList: ListId | null;
  truncated: RelationshipSkew;
  /** `null` on `/sample` and until the queue is ready. */
  cleanup: { queueTotal: number; processed: number; allReviewed: boolean } | null;
  exportControls: ReactNode;
}) {
  const { t } = useTranslation('results');
  const queue = openList === 'notFollowingBack' && cleanup?.queueTotal ? cleanup : null;
  const cleanupLeads = queue !== null && !queue.allReviewed && !namesTruncatedFile(truncated);

  return (
    // Columns for as many buttons as there are: one fills the row, two halve it.
    <div className="grid auto-cols-fr grid-flow-col gap-2 lg:flex">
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
      {isValidElement<ExportLook>(exportControls)
        ? cloneElement(exportControls, {
            variant: cleanupLeads ? 'outline' : 'default',
            fullWidth: true,
          })
        : exportControls}
    </div>
  );
}
