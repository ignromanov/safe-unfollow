import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { DateRangeCard } from '@/components/guide/DateRangeCard';
import { ExportPath, PathChevron, POINTER_ONLY, TOUCH_ONLY } from '@/components/guide/ExportPath';
import { Logo } from '@/components/Logo';
import { RTL_LANGUAGES } from '@/config/languages';
import { EXPORT_STEPS, exportStepNumber, type ExportStepKey } from '@/config/export-steps';
import { renderInlineTag } from '@/lib/i18n-tag';
import { cn } from '@/lib/utils';

/** `both` is for prerendered pages, which are built before the device is known. */
export type StepsVariant = 'app' | 'web' | 'both';

interface ExportStepsProps {
  variant: StepsVariant;
  /** The step a link asked for. */
  current?: ExportStepKey | null;
  /** Pip beside step 4, pointing at our address. Only the guide has the room. */
  pip?: boolean;
}

/** Same condition as `useIsTouchDevice`; the hidden half is display:none. */

/**
 * A ref, not an effect: inside a Radix portal the row appears later than the effects of the
 * component that asked for it.
 */
const bringIntoView = (row: HTMLLIElement | null) => row?.scrollIntoView({ block: 'nearest' });

/** "A › B › C" as bold segments that wrap whole, joined by blue chevrons. */
function PathText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(' › ');
  return (
    <p className={cn('pt-1 font-semibold leading-5', className)}>
      {parts.map((part, index) => (
        <span key={index} className="inline-block">
          <span>{part}</span>
          {index < parts.length - 1 && (
            <span className="mx-1">
              <PathChevron />
            </span>
          )}{' '}
        </span>
      ))}
    </p>
  );
}

function StepOne({ variant }: { variant: StepsVariant }) {
  const { t } = useTranslation('wizard');
  const web = t('guide.steps.openExport.web');
  if (variant === 'app') return <ExportPath />;
  if (variant === 'web') return <PathText text={web} />;
  return (
    <>
      <ExportPath className={TOUCH_ONLY} />
      <PathText text={web} className={POINTER_ONLY} />
    </>
  );
}

// The line between tiles. It runs under the next tile, which is opaque and above it.
const LINE =
  'before:absolute before:start-[13px] before:top-7 before:-bottom-6 before:w-0.5 before:bg-border';

export function ExportSteps({ variant, current = null, pip = false }: ExportStepsProps) {
  const { t, i18n } = useTranslation('wizard');
  const rtl = (RTL_LANGUAGES as readonly string[]).includes(i18n.language);

  const content: Record<ExportStepKey, ReactNode> = {
    openExport: <StepOne variant={variant} />,
    createExport: <PathText text={t('guide.steps.createExport')} />,
    dateRange: (
      <>
        <DateRangeCard />
        <p className="mt-1 text-[13px] leading-snug text-foreground">{t('guide.dateRange.rest')}</p>
      </>
    ),
    startExport: (
      <PathText text={t('guide.steps.startExport')} className={cn(pip && 'pe-[72px]')} />
    ),
  };

  return (
    <ol className="flex flex-col gap-2 text-sm text-foreground">
      {EXPORT_STEPS.map(step => (
        <li
          key={step}
          ref={step === current ? bringIntoView : undefined}
          aria-current={step === current ? 'step' : undefined}
          className={cn(
            'relative flex gap-3',
            LINE,
            // The last stretch runs into the brand colour of the logo it ends on.
            step === 'startExport' &&
              'before:bg-linear-to-b before:from-border before:to-brand-mid',
            // As tall as Pip (68 px, 9 px of him below the row), so he never reaches up over step 3.
            pip && step === 'startExport' && 'min-h-[59px] [@media(max-height:600px)]:min-h-0'
          )}
        >
          <span
            className={cn(
              'relative z-[1] flex size-7 shrink-0 items-center justify-center rounded-[10px] border-2 border-primary text-sm font-black',
              step === current
                ? 'bg-primary text-primary-foreground'
                : 'bg-card text-primary-strong'
            )}
          >
            {exportStepNumber(step)}
          </span>
          <div className="min-w-0 flex-1">{content[step]}</div>
          {pip && step === 'startExport' && (
            <img
              src={rtl ? '/pip-guide-rtl.webp' : '/pip-guide.webp'}
              alt=""
              width={68}
              height={68}
              loading="lazy"
              decoding="async"
              className="pointer-events-none absolute end-0 -bottom-[9px] z-[1] size-[68px] [@media(max-height:600px)]:hidden"
            />
          )}
        </li>
      ))}
      <li className="relative flex gap-3">
        {/* The address beside it says the name; the logo is the finish line, not a word. */}
        <span aria-hidden="true" className="relative z-[1] shrink-0">
          <Logo size={28} />
        </span>
        <div className="min-w-0 flex-1 pt-1">
          <p className="leading-5">
            {renderInlineTag(t('guide.finish'), 'strong', address => (
              <strong>
                <bdi>{address}</bdi>
              </strong>
            ))}
          </p>
          <p className="text-[13px] leading-snug text-muted-foreground">{t('guide.finishTime')}</p>
        </div>
      </li>
    </ol>
  );
}
