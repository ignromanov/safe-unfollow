import { Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useEdition } from '@/hooks/useEdition';
import { warmProFlows } from '@/lib/pro/pro-flows-loader';
import { openProStatus } from '@/lib/pro/pro-sheet-opener';

/**
 * The header's mark of an own build, in Pro's place. Only on this computer, where everything is
 * open; a copy at another address shows nothing here. The label leaves the screen on phones,
 * where the longer translations do not fit beside the header's other controls.
 */
export function SelfBuildChip() {
  const { t } = useTranslation('common');
  if (useEdition() !== 'local') return null;
  return (
    <button
      type="button"
      onClick={openProStatus}
      onPointerEnter={warmProFlows}
      onFocus={warmProFlows}
      className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full"
    >
      <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 text-sm font-bold whitespace-nowrap">
        <Wrench className="size-4" aria-hidden="true" />
        <span className="max-sm:sr-only">{t('selfBuild.chip')}</span>
      </span>
    </button>
  );
}
