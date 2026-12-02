import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountListSection } from '@/components/AccountListSection';
import { ResultsSkeleton } from '@/components/ResultsSkeleton';
import { useSampleData } from '@/hooks/useSampleData';

/**
 * Sample data page
 * NOT prerendered - loads demo data dynamically
 */
export function Component() {
  const { t } = useTranslation('common');
  const { load: loadSampleData, state: sampleState, data: sampleData } = useSampleData();
  const sampleLoadTriggeredRef = useRef(false);

  // Trigger sample data load on first visit
  useEffect(() => {
    if (sampleState === 'idle' && !sampleLoadTriggeredRef.current) {
      sampleLoadTriggeredRef.current = true;
      loadSampleData().catch(() => {
        sampleLoadTriggeredRef.current = false;
      });
    }
  }, [sampleState, loadSampleData]);

  // Loading state: the same picture /results draws before its data, so the page does not
  // change shape when the sample arrives.
  if (sampleState === 'loading' || sampleState === 'idle') {
    return <ResultsSkeleton />;
  }

  // Error state
  if (sampleState === 'error') {
    return (
      <div className="flex-1 flex items-center justify-center py-24">
        <div className="text-center">
          <p className="text-destructive-text mb-4">Failed to generate sample data</p>
          <button
            type="button"
            onClick={() => {
              sampleLoadTriggeredRef.current = false;
              loadSampleData();
            }}
            className="inline-flex min-h-11 items-center justify-center px-4 text-primary-strong font-bold hover:underline"
          >
            {t('buttons.tryAgain')}
          </button>
        </div>
      </div>
    );
  }

  // Success - show sample data
  if (sampleState === 'success' && sampleData) {
    return (
      <AccountListSection
        fileHash={sampleData.fileHash}
        accountCount={sampleData.accountCount}
        filename="Sample Data (Demo)"
        isSample={true}
      />
    );
  }

  return null;
}

export default Component;
