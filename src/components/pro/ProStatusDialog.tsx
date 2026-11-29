import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getCustomerPortalUrl } from '@/lib/export/unlock';

import { ProMark } from './ProMark';

export interface ProStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Swap this browser to another key: manual entry. */
  onEnterKey: () => void;
}

/**
 * What a Pro owner meets from the header instead of the sale (design §5.1).
 * No end date anywhere: the public `validate` answers only `{valid}`, and a
 * date estimated from activation is wrong on every browser activated later.
 */
export function ProStatusDialog({ open, onOpenChange, onEnterKey }: ProStatusDialogProps) {
  const { t } = useTranslation('common');
  const portal = getCustomerPortalUrl();

  return (
    <ExportSheet open={open} onOpenChange={onOpenChange}>
      {/* Your Pro (design system: ProStatus): a filled spark tile on pro-bg, then
          housekeeping, never an upsell. */}
      <DialogHeader className="pe-8 text-start">
        <span className="mb-1 grid size-12 place-items-center rounded-[14px] bg-pro-bg text-pro-fg">
          <ProMark variant="filled" className="size-[26px]" />
        </span>
        <DialogTitle className="font-display text-[22px] leading-7 font-extrabold tracking-[-0.04em]">
          {t('pro.status.title')}
        </DialogTitle>
        <DialogDescription>{t('pro.status.body')}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <Button
          variant="outline"
          size="lg"
          onClick={onEnterKey}
          className="min-h-12 rounded-2xl border-border bg-card text-[15px] font-semibold"
        >
          {t('pro.status.otherKey')}
        </Button>
        {portal ? (
          <a
            href={portal}
            target="_blank"
            rel="noopener noreferrer"
            className="mx-auto inline-flex min-h-11 items-center px-1 text-[13px] font-medium text-primary-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t('pro.status.portal')}
          </a>
        ) : null}
      </div>
    </ExportSheet>
  );
}
