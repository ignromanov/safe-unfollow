import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * The one setting the reader changes, drawn the way Instagram lists it. Wrong here, the file is
 * still accepted and the answer is wrong, so this is the only permanent highlight in the guide.
 *
 * `<bdi>`: a locale may keep Meta's English label, which must not reorder an Arabic row.
 */
export function DateRangeCard() {
  const { t } = useTranslation('wizard');

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border-2 border-primary bg-primary/10 px-3 py-2 text-sm text-foreground">
      <bdi className="font-semibold">{t('guide.dateRange.label')}</bdi>
      <span className="inline-flex items-center gap-1.5">
        <bdi className="text-muted-foreground line-through">{t('guide.dateRange.from')}</bdi>
        <ArrowRight size={16} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
        <bdi className="font-bold">{t('guide.dateRange.to')}</bdi>
      </span>
    </div>
  );
}
