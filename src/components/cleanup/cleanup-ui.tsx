import { Info, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Alert, AlertDescription } from '@/components/ui/alert';
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import { renderInlineTag } from '@/lib/i18n-tag';
import { cn } from '@/lib/utils';

import { ACTION_ICONS, ACTION_LABEL_KEYS } from './cleanup-copy';

/**
 * Shared pieces of the cleanup family (queue card, return sheet, list bar, marked rows), so the
 * four surfaces cannot drift apart again: one card shell, one way to print a handle inside a
 * translated sentence, one chip per mark, one notice.
 */

/** Same shell as the filter card and the account list beside it on /results. */
export function CleanupCard({
  children,
  className,
  labelledBy,
}: {
  children: ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={cn(
        'space-y-4 rounded-4xl border border-border bg-card p-5 shadow-sm md:p-6',
        className
      )}
    >
      {children}
    </section>
  );
}

/**
 * A handle is nobody's word to translate, and it reads left to right inside Arabic too.
 * `bdi` keeps the `@` on the left of the name in an RTL sentence.
 */
export function Handle({ username }: { username: string }) {
  const name = username.replace(/^@+/, '');
  return (
    <bdi translate="no" dir="ltr">
      @{name}
    </bdi>
  );
}

/** A translated sentence whose `<handle>@name</handle>` part is printed as a `Handle`. */
export function HandleText({ text }: { text: string }) {
  return (
    <>
      {renderInlineTag(text, 'handle', content => (
        <Handle username={content} />
      ))}
    </>
  );
}

/**
 * A mark is the reader's own note, not a fact from the export, so it does not borrow the
 * relationship badges' colours: neutral chip, icon plus word, never colour alone.
 */
export function MarkChip({ state, className }: { state: CleanupMarkState; className?: string }) {
  const { t } = useTranslation('results');
  const Icon = ACTION_ICONS[state];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-muted px-2 py-1 text-xs leading-none font-semibold text-foreground',
        className
      )}
    >
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      {t(ACTION_LABEL_KEYS[state])}
    </span>
  );
}

/** Built on the system Alert. `role="note"`: these are standing advice, not interruptions. */
export function CleanupNotice({
  children,
  onDismiss,
}: {
  children: ReactNode;
  onDismiss?: () => void;
}) {
  const { t } = useTranslation('results');
  return (
    <Alert role="note" className={cn('rounded-2xl bg-muted', onDismiss && 'pe-12')}>
      <Info aria-hidden="true" />
      <AlertDescription className="text-xs text-foreground">{children}</AlertDescription>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('cleanup.notices.dismiss')}
          className="absolute end-0.5 top-0.5 inline-flex size-11 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/80 touch-manipulation"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </Alert>
  );
}
