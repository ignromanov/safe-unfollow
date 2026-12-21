import { ArrowRight, CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * The one setting the reader changes, drawn the way Instagram lists it. Wrong here, the file is
 * still accepted and the answer is wrong, so this is the only permanent highlight in the guide.
 *
 * `<bdi>`: a locale may keep Meta's English label, which must not reorder an Arabic row.
 * The crossed-out value stays in the foreground colour: muted on this fill measured 4.20:1.
 */
export function DateRangeCard() {
  const { t } = useTranslation('wizard');

  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-[14px] border-2 border-primary bg-primary/10 px-2.5 py-1.5 text-sm font-semibold text-foreground">
      <CalendarDays size={18} className="shrink-0" aria-hidden="true" />
      <bdi>{t('guide.dateRange.label')}</bdi>
      <span className="ms-auto inline-flex items-center gap-1.5">
        <bdi className="font-medium line-through">{t('guide.dateRange.from')}</bdi>
        <ArrowRight size={15} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
        <bdi className="font-bold">{t('guide.dateRange.to')}</bdi>
      </span>
    </div>
  );
}
