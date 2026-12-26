import { useEffect, useRef } from 'react';
import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AccountListSection } from '@/components/AccountListSection';
import { ResultsSkeleton } from '@/components/ResultsSkeleton';
import { Button } from '@/components/ui/button';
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
    return <ResultsSkeleton isSample />;
  }

  // Error state
  if (sampleState === 'error') {
    return (
      <div className="flex-1 flex items-center justify-center py-24">
        <div
          role="alert"
          className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-sm"
        >
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive-text">
            <CircleAlert className="size-6" aria-hidden="true" />
          </div>
          <p className="font-display text-lg font-bold text-destructive-text mb-2">
            {t('sample.error')}
          </p>
          <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
            {t('sample.errorHint')}
          </p>
          <Button
            type="button"
            size="lg"
            onClick={() => {
              sampleLoadTriggeredRef.current = false;
              loadSampleData().catch(() => {
                sampleLoadTriggeredRef.current = false;
              });
            }}
            className="min-h-11 rounded-2xl px-6 font-bold"
          >
            {t('buttons.tryAgain')}
          </Button>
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
