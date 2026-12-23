import type { BadgeKey } from '@/core/types';
import type { CountsStatus } from '@/hooks/useAccountFiltering';
import { RotateCw } from 'lucide-react';
import { memo, useId } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { StatValueSkeleton } from './SkeletonLoader';

export interface StatCardProps {
  icon: ReactNode;
  label: string;
  /** Short plain-language description of who is included in this filter. */
  hint?: string;
  /** null until the count is the answer: a zero here would be read as a real zero. */
  value: number | null;
  /** Whether `value` is the answer yet; drawn as a skeleton, a number, or "—" with a retry. */
  status: CountsStatus;
  /** Reads the counts again; shown only in `error`. */
  onRetry?: () => void;
  colorClass: string;
  badgeType?: BadgeKey;
  isActive: boolean;
  onClick: (type: BadgeKey) => void;
  disabled?: boolean;
}

function StatValue({
  value,
  status,
  language,
}: {
  value: number | null;
  status: CountsStatus;
  language?: string;
}) {
  if (status === 'loading') return <StatValueSkeleton />;
  if (status === 'error' || value === null) return <>—</>;
  return <>{value.toLocaleString(language)}</>;
}

export const StatCard = memo(function StatCard({
  icon,
  label,
  hint,
  value,
  status,
  onRetry,
  colorClass,
  badgeType,
  isActive,
  onClick,
  disabled,
}: StatCardProps) {
  const { t, i18n } = useTranslation(['results', 'common']);
  const hintId = useId();

  return (
    // The retry control is a sibling of the toggle, never inside it: a button in a button is
    // invalid HTML and breaks both keyboard and screen-reader semantics. Filtering does not
    // depend on the counts, so the toggle keeps working while they are in error.
    <div className="relative h-full">
      <button
        type="button"
        onClick={() => badgeType && onClick(badgeType)}
        className={`p-5 md:p-6 rounded-3xl border transition-all flex flex-col items-start gap-3 md:gap-4 text-start group h-full w-full disabled:opacity-60 disabled:cursor-default ${
          isActive
            ? 'bg-primary border-primary shadow-lg [@media(hover:hover)]:scale-[1.02]'
            : 'bg-card border-border hover:border-primary/50 shadow-sm'
        }`}
        aria-label={t(isActive ? 'filters.removeFilterPlain' : 'filters.addFilterPlain', {
          ns: 'results',
          label,
          defaultValue: `${isActive ? 'Remove' : 'Add'} ${label} filter`,
        })}
        aria-describedby={hint ? hintId : undefined}
        aria-pressed={isActive}
        disabled={!badgeType || disabled}
      >
        <div
          className={`p-2.5 rounded-xl transition-transform ${
            isActive ? 'bg-white/20 text-primary-foreground' : `${colorClass} group-hover:scale-110`
          }`}
        >
          {icon}
        </div>
        <div className="space-y-0.5 md:space-y-1">
          <div
            className={`text-xl md:text-3xl font-display font-extrabold tabular-nums tracking-tight leading-none ${
              isActive ? 'text-primary-foreground' : 'text-foreground'
            }`}
          >
            <StatValue value={value} status={status} language={i18n.language} />
          </div>
          <div
            className={`text-xs font-black uppercase tracking-widest leading-none ${
              isActive ? 'text-primary-foreground/90' : 'text-muted-foreground'
            }`}
          >
            {label}
          </div>
          {hint && (
            <div
              id={hintId}
              className={`pt-0.5 text-xs font-normal leading-snug ${
                isActive ? 'text-primary-foreground/90' : 'text-muted-foreground'
              }`}
            >
              {hint}
            </div>
          )}
        </div>
      </button>
      {status === 'error' && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          aria-label={t('buttons.tryAgain', { ns: 'common' })}
          className={`absolute top-2 end-2 inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
            isActive
              ? 'text-primary-foreground hover:bg-white/20'
              : 'text-muted-foreground hover:bg-accent hover:text-foreground'
          }`}
        >
          <RotateCw size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
});
