import { Eye, EyeOff } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { MARK_STYLES } from '@/constants/mark-styles';
import type { CleanupCountsByState } from '@/hooks/useCleanupQueue';
import { CLEANUP_MARK_STATES, type CleanupMarkState } from '@/lib/cleanup/marks-db';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';
import { cn } from '@/lib/utils';

import { ACTION_ICONS, ACTION_LABEL_KEYS } from './cleanup-copy';

// 32px to the eye on every viewport, so the header row stays a header; the ::after strip
// widens the press area to 44px top to bottom without growing the pill.
const PILL =
  "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap transition-colors outline-none after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] focus-visible:ring-[3px] focus-visible:ring-ring/80 touch-manipulation";

/**
 * The list card's own header ("Accounts (897)") carries the marked-rows control, so the line above
 * the card keeps only what the list is and how to export it. One pill with the count, pressed while
 * those rows are in the list. The label never flips; the count flashes when it changes, the cue
 * that a row just left the list. (Paused questions are switched back on from the queue's card,
 * `CleanupInvite`, where the reader can tell what they belong to.)
 */
export function MarkedListControls({
  countsByState,
  hideProcessed,
  onToggleHideProcessed,
}: {
  countsByState: CleanupCountsByState;
  hideProcessed: boolean;
  onToggleHideProcessed: (next: boolean) => void;
}) {
  const { t } = useTranslation('results');
  const total = countsByState.total;
  if (total === 0) return null;
  const shown = !hideProcessed;

  return (
    <button
      type="button"
      aria-pressed={shown}
      aria-label={`${t('cleanup.listHeader.markedShown', { count: total })} — ${t('cleanup.listHeader.showInList')}`}
      onClick={() => {
        onToggleHideProcessed(shown);
        cleanupTelemetry.markedToggle('header', 'all', !shown);
      }}
      className={cn(
        PILL,
        'shrink-0',
        shown
          ? 'border-primary/40 bg-primary/10 text-primary-strong hover:bg-primary/15'
          : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent'
      )}
    >
      {shown ? (
        <Eye className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span
        key={total}
        data-flash=""
        className="rounded px-0.5 tabular-nums motion-safe:animate-[su-flash_1.2s_ease-out]"
      >
        {t('cleanup.listHeader.markedShown', { count: total })}
      </span>
    </button>
  );
}

/**
 * "Your marks" in the filter sheet, beside the eleven badges: one chip per mark state that has
 * rows, pressed when those rows are shown in the list. Each chip wears its mark's colour.
 */
export function MarkFilterChips({
  countsByState,
  shownMarkStates,
  onToggleMarkState,
}: {
  countsByState: CleanupCountsByState;
  shownMarkStates: ReadonlySet<CleanupMarkState>;
  onToggleMarkState: (state: CleanupMarkState) => void;
}) {
  const { t, i18n } = useTranslation('results');
  const titleId = useId();
  const states = CLEANUP_MARK_STATES.filter(state => countsByState[state] > 0);
  if (states.length === 0) return null;
  const format = new Intl.NumberFormat(i18n.language);

  return (
    <section className="mt-6 border-t border-border pt-6" aria-labelledby={titleId}>
      <h3
        id={titleId}
        className="mb-1 text-xs font-black tracking-widest text-muted-foreground uppercase"
      >
        {t('cleanup.filters.title')}
      </h3>
      <p className="mb-3 text-xs text-muted-foreground">{t('cleanup.filters.hint')}</p>
      <div className="grid grid-cols-2 gap-2.5">
        {states.map(state => {
          const shown = shownMarkStates.has(state);
          const Icon = ACTION_ICONS[state];
          return (
            <button
              key={state}
              type="button"
              aria-pressed={shown}
              data-mark-filter={state}
              onClick={() => {
                onToggleMarkState(state);
                cleanupTelemetry.markedToggle('filters', state, !shown);
              }}
              className={cn(
                'flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-start text-xs font-bold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80 touch-manipulation',
                shown
                  ? cn(MARK_STYLES[state].button, 'text-foreground')
                  : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/40 hover:bg-accent'
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon
                  className={cn('size-4 shrink-0', MARK_STYLES[state].icon)}
                  aria-hidden="true"
                />
                <span className="truncate">{t(ACTION_LABEL_KEYS[state])}</span>
              </span>
              <span className="rounded-lg bg-muted px-2 py-0.5 tabular-nums text-foreground/70">
                {format.format(countsByState[state])}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
