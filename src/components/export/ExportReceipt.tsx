import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ExportScopeBar } from '@/components/export/ExportScopeBar';
import { OfficialVersionLink } from '@/components/pro/OfficialVersionLink';
import { WrapButton } from '@/components/ui/wrap-button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FREE_EXPORT_ROWS } from '@/lib/export/free-tier';
import { isKeyless } from '@/lib/pro/edition';

/** Shared by every action button in the export flow. */
export const EXPORT_ACTION_CLASS = 'min-h-12 rounded-2xl font-bold';

export interface SavedScreenProps {
  filename: string;
  /** The file is the free sample, cut from a longer view. */
  sample: boolean;
  /** Rows in the view the file was made from. */
  total: number;
}

/**
 * "Saved to your device". A live region, so the scope bar under a sample's receipt is
 * announced with it: the file exists, and here is how much of the list it holds.
 */
export function SavedScreen({ filename, sample, total }: SavedScreenProps) {
  const { t, i18n } = useTranslation('results');
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3">
      <DialogHeader className="text-start">
        <DialogTitle className="flex items-center gap-2 pe-8">
          <Check className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          {t('export.dialog.savedTitle')}
        </DialogTitle>
        <DialogDescription className="break-words">
          {sample
            ? t('export.dialog.savedSampleBody', {
                filename,
                rows: FREE_EXPORT_ROWS,
                total: total.toLocaleString(i18n.language),
              })
            : t('export.dialog.savedBody', {
                filename,
                total: total.toLocaleString(i18n.language),
              })}
        </DialogDescription>
      </DialogHeader>
      <p className="text-xs leading-normal text-muted-foreground">
        {t('export.dialog.savedWhere')}
      </p>
      {sample ? <ExportScopeBar rows={FREE_EXPORT_ROWS} total={total} isPro={false} /> : null}
    </div>
  );
}

/** "Get the full export with Pro": primary on the receipt, outline beside the Download button. */
export function UpgradeButton({
  variant,
  disabled,
  onClick,
}: {
  variant?: 'outline';
  disabled?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation('results');
  if (isKeyless()) return <OfficialVersionLink variant={variant} className={EXPORT_ACTION_CLASS} />;
  return (
    <WrapButton
      size="lg"
      variant={variant}
      className={EXPORT_ACTION_CLASS}
      disabled={disabled}
      onClick={onClick}
    >
      {t('export.dialog.upgrade')}
    </WrapButton>
  );
}

export interface ExportReceiptActionsProps {
  sample: boolean;
  onAgain: () => void;
  onUpgrade: () => void;
  onDone: () => void;
}

/**
 * The receipt's buttons. A whole file: "Export again" leads, because another format of
 * the same list is the whole point of having paid (design.md §4.4). A sample: the whole
 * list leads, and there is no "Export again" — it would hand over the same ten rows.
 */
export function ExportReceiptActions({
  sample,
  onAgain,
  onUpgrade,
  onDone,
}: ExportReceiptActionsProps) {
  const { t } = useTranslation('results');
  return (
    <>
      {sample ? (
        <UpgradeButton onClick={onUpgrade} />
      ) : (
        <WrapButton size="lg" className={EXPORT_ACTION_CLASS} onClick={onAgain}>
          {t('export.dialog.again')}
        </WrapButton>
      )}
      <WrapButton size="lg" variant="outline" className={EXPORT_ACTION_CLASS} onClick={onDone}>
        {t('export.dialog.done')}
      </WrapButton>
    </>
  );
}
