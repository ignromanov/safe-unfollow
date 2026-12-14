import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { MARK_STYLES } from '@/constants/mark-styles';
import type { AskPause, CleanupCountsByState } from '@/hooks/useCleanupQueue';
import { CLEANUP_MARK_STATES, type CleanupMarkState } from '@/lib/cleanup/marks-db';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';
import { cn } from '@/lib/utils';

import { ACTION_ICONS, ACTION_LABEL_KEYS } from './cleanup-copy';

const LINK_BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center rounded-lg px-1 text-sm font-semibold text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/80 touch-manipulation sm:min-h-0';

/**
 * Sits in the list's own count line ("Showing 203 of 218 · 15 marked hidden · Show"), so showing
 * marked rows is part of the line that already says what the list contains. The count flashes
 * when it changes — the cue that a row just left the list. Also where paused questions come back.
 */
export function MarkedCountLine({
  countsByState,
  hideProcessed,
  onToggleHideProcessed,
  askPaused,
  onResumeAsk,
}: {
  countsByState: CleanupCountsByState;
  hideProcessed: boolean;
  onToggleHideProcessed: (next: boolean) => void;
  askPaused: AskPause;
  onResumeAsk: () => void;
}) {
  const { t } = useTranslation('results');
  const total = countsByState.total;
  if (total === 0 && askPaused === 'none') return null;

  const toggle = () => {
    onToggleHideProcessed(!hideProcessed);
    cleanupTelemetry.markedToggle('header', 'all', hideProcessed);
  };

  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
      {total > 0 && (
        <>
          <span aria-hidden="true">·</span>
          <span
            key={total}
            data-flash=""
            className="rounded-md px-0.5 font-semibold tabular-nums motion-safe:animate-[su-flash_1.2s_ease-out]"
          >
            {t(
              hideProcessed ? 'cleanup.listHeader.markedHidden' : 'cleanup.listHeader.markedShown',
              {
                count: total,
              }
            )}
          </span>
          <button
            type="button"
            onClick={toggle}
            aria-pressed={!hideProcessed}
            className={LINK_BUTTON}
          >
            {t(hideProcessed ? 'cleanup.listHeader.show' : 'cleanup.listHeader.hide')}
          </button>
        </>
      )}
      {askPaused !== 'none' && (
        <>
          <span aria-hidden="true">·</span>
          <span>{t('cleanup.listHeader.askPaused')}</span>
          <button type="button" onClick={onResumeAsk} className={LINK_BUTTON}>
            {t('cleanup.listHeader.askResume')}
          </button>
        </>
      )}
    </p>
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
