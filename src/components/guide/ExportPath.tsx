import type { ReactNode } from 'react';
import { CircleUserRound, FileText, Infinity as InfinityIcon, Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

/**
 * Prerendered surfaces carry both device variants and CSS shows one: the same condition as
 * `useIsTouchDevice`, and the hidden variant is display:none.
 */
export const TOUCH_ONLY = '[@media(hover:hover)]:hidden';
export const POINTER_ONLY = '[@media(hover:none)]:hidden';

/** The chevron of a path: blue, so the eye counts the moves. Read as nothing by a screen reader. */
export function PathChevron() {
  return (
    <span
      aria-hidden="true"
      className="inline-block min-w-2 text-center font-extrabold text-primary-strong"
    >
      ›
    </span>
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[30px] items-center gap-2 py-1 ps-2.5 pe-3 font-semibold leading-tight">
      {children}
    </div>
  );
}

/**
 * Step 1 inside the Instagram app, drawn as the four moves the reader makes. It knows nothing of
 * the device: a prerendered page shows or hides it with CSS, the guide by `isTouch`.
 */
export function ExportPath({ className }: { className?: string }) {
  const { t } = useTranslation('wizard');

  return (
    <div className={cn('rounded-[14px] bg-muted py-1 text-sm text-foreground', className)}>
      <Row>
        <span className="inline-block min-w-2" />
        <CircleUserRound size={18} className="shrink-0" aria-hidden="true" />
        <span>{t('guide.path.profile')}</span>
        <PathChevron />
        <Menu size={18} className="shrink-0" aria-hidden="true" />
      </Row>
      <Row>
        <PathChevron />
        <InfinityIcon size={18} className="shrink-0" aria-hidden="true" />
        <span>
          {t('guide.path.account')}{' '}
          <small className="text-[13px] font-medium">{t('guide.path.accountAlt')}</small>
        </span>
      </Row>
      <Row>
        <PathChevron />
        <FileText size={18} className="shrink-0" aria-hidden="true" />
        <span>{t('guide.path.info')}</span>
      </Row>
      <Row>
        <PathChevron />
        <span>{t('guide.path.export')}</span>
      </Row>
    </div>
  );
}
