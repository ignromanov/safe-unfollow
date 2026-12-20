import { useTranslation } from 'react-i18next';

import { DateRangeCard } from '@/components/guide/DateRangeCard';
import { EXPORT_STEPS, exportStepNumber, type ExportStepKey } from '@/config/export-steps';
import { cn } from '@/lib/utils';

/** `both` is for prerendered pages, which are built before the device is known. */
export type StepsVariant = 'app' | 'web' | 'both';

interface ExportStepsProps {
  variant: StepsVariant;
  /** The step a link asked for. */
  current?: ExportStepKey | null;
}

/**
 * A ref, not an effect: inside a Radix portal the row appears later than the effects of the
 * component that asked for it.
 */
const bringIntoView = (row: HTMLLIElement | null) => row?.scrollIntoView({ block: 'nearest' });

export function ExportSteps({ variant, current = null }: ExportStepsProps) {
  const { t } = useTranslation('wizard');

  const content: Record<ExportStepKey, React.ReactNode> = {
    openExport: t(`guide.steps.openExport.${variant}`),
    createExport: t('guide.steps.createExport'),
    dateRange: (
      <>
        {t('guide.steps.dateRange')}
        <div className="my-1">
          <DateRangeCard />
        </div>
        <span className="text-muted-foreground">{t('guide.dateRange.rest')}</span>
      </>
    ),
    startExport: t('guide.steps.startExport'),
  };

  return (
    <ol className="flex flex-col gap-1.5">
      {EXPORT_STEPS.map(step => (
        <li
          key={step}
          ref={step === current ? bringIntoView : undefined}
          aria-current={step === current ? 'step' : undefined}
          className={cn(
            'flex gap-3 rounded-xl border border-transparent px-1 py-0.5 text-sm leading-snug text-foreground',
            step === current && 'border-primary'
          )}
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">
            {exportStepNumber(step)}
          </span>
          <div className="min-w-0 flex-1 pt-0.5">{content[step]}</div>
        </li>
      ))}
    </ol>
  );
}
