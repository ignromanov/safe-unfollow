import { useTranslation } from 'react-i18next';

import { useUploadCaveats } from '@/hooks/useUploadCaveats';
import type { ProSheetSource } from '@/lib/export/pro-plans';
import { pageOf } from '@/lib/pro/pro-page';
import { useAppStore } from '@/lib/store';

/** The ways in that sell work on the list itself. */
const SELLS_THE_LIST: ReadonlySet<ProSheetSource> = new Set(['export', 'quota']);

/**
 * Says before payment that the list on sale may hold people who follow the buyer (GH#327).
 * Not on /sample, where the open list is not the stored file.
 */
export function IncompleteFileLine({ source }: { source: ProSheetSource }) {
  if (!SELLS_THE_LIST.has(source) || pageOf(window.location.pathname) === 'sample') return null;
  return <Line />;
}

function Line() {
  const { t } = useTranslation('results');
  const fileHash = useAppStore(s => s.fileMetadata?.fileHash ?? null);
  const { truncatedRelationshipFile } = useUploadCaveats(fileHash);

  if (truncatedRelationshipFile !== 'followers') return null;
  return (
    <p
      role="status"
      className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm leading-snug text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
    >
      {t('caveat.truncated.paywall')}
    </p>
  );
}
