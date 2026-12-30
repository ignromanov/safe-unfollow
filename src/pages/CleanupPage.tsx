import { CleanupQueueSection } from '@/components/cleanup/CleanupQueueSection';
import { Hero } from '@/components/Hero';
import { IncompleteExportGate } from '@/components/IncompleteExportGate';
import { useForgetDeletedFile } from '@/hooks/useForgetDeletedFile';
import { useIsClient } from '@/hooks/useIsClient';
import { useResultsFile } from '@/hooks/useResultsFile';

/**
 * The cleanup queue's own page (`/cleanup`, noindex like /results). Prerendered from an empty
 * store, so it answers the same two questions /results does: before hydration nobody has read
 * the store (a placeholder), and once hydrated with no file there is nothing to clean (Hero).
 */
export function Component() {
  const isClient = useIsClient();
  const resultsFile = useResultsFile();
  useForgetDeletedFile(resultsFile?.fileHash ?? null);

  if (!isClient) return <CleanupPlaceholder />;
  if (!resultsFile?.fileHash) return <Hero hasData={false} />;
  return (
    <IncompleteExportGate
      key={resultsFile.fileHash}
      fileHash={resultsFile.fileHash}
      fallback={<CleanupPlaceholder />}
    >
      <CleanupQueueSection fileHash={resultsFile.fileHash} />
    </IncompleteExportGate>
  );
}

function CleanupPlaceholder() {
  return (
    <div className="mx-auto w-full max-w-xl py-6 md:py-10">
      <div aria-busy="true" className="h-[30rem] rounded-4xl border border-border bg-card" />
    </div>
  );
}

export default Component;
