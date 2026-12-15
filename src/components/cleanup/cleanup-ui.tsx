import { Info, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { WrapButton } from '@/components/ui/wrap-button';
import { MARK_STYLES } from '@/constants/mark-styles';
import type { CleanupAction } from '@/hooks/useCleanupQueue';
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import { renderInlineTag } from '@/lib/i18n-tag';
import { cn } from '@/lib/utils';

import { ACTION_ICONS, ACTION_LABEL_KEYS } from './cleanup-copy';

/**
 * Shared pieces of the cleanup family (queue card, return sheet, list bar, marked rows), so the
 * four surfaces cannot drift apart again: one card shell, one way to print a handle inside a
 * translated sentence, one chip per mark, one notice.
 */

/** The card's title; `id` is what `CleanupCard`'s `labelledBy` points at. */
export function CardHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="font-display text-lg leading-snug font-bold text-foreground">
      {children}
    </h2>
  );
}

/** Title with the line of explanation under it, the head of every resting card. */
export function CardHead({
  id,
  title,
  body,
  bodyClassName = 'text-sm leading-relaxed text-muted-foreground',
}: {
  id: string;
  title: ReactNode;
  body: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <div className="space-y-1.5">
      <CardHeading id={id}>{title}</CardHeading>
      <p className={bodyClassName}>{body}</p>
    </div>
  );
}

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
 * A mark is the reader's own note, not a fact from the export: round, sentence case, an icon and
 * the word, in the mark's own colour (`MARK_STYLES`) — the same colour as the button that set it.
 */
export function MarkChip({ state, className }: { state: CleanupMarkState; className?: string }) {
  const { t } = useTranslation('results');
  const Icon = ACTION_ICONS[state];
  return (
    <span
      data-mark={state}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs leading-4 font-semibold',
        MARK_STYLES[state].chip,
        className
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      {t(ACTION_LABEL_KEYS[state])}
    </span>
  );
}

/** The answer did not reach this browser's storage. Rendered inside a live region the caller keeps mounted. */
export function SaveFailedMessage() {
  const { t } = useTranslation('results');
  return (
    <p className="rounded-2xl bg-destructive/10 px-3 py-2 text-sm text-destructive-text">
      {t('cleanup.saveFailed')}
    </p>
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
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDismiss}
          aria-label={t('cleanup.notices.dismiss')}
          className="absolute end-0.5 top-0.5 rounded-xl text-muted-foreground sm:size-11"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      )}
    </Alert>
  );
}

/**
 * Icon and label as one run of text. Beside a label that wraps, a flex sibling icon
 * stays at the edge of the full-width text box; inline, it travels with the first line.
 */
export function InlineIconLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="min-w-0 [&_svg]:me-2 [&_svg]:inline-block [&_svg]:align-[-0.1875em]">
      {icon}
      {children}
    </span>
  );
}

/**
 * One answer to "what did you do". A mark answer wears its mark's colour (`MARK_STYLES.button`
 * and the coloured icon), so the button and the chip it leaves in the list read as one thing.
 * `later` sets no mark and stays neutral. `locked`: an Instagram action past today's free
 * limit — dimmed, with the Pro outline running its light, and a press opens Pro instead.
 * `stacked`: icon above the label. Use it in grid cells: a wrapped label fills the cell's
 * width, so an icon beside it drifts to the edge while a one-line neighbour's stays centred.
 */
export function AnswerButton({
  action,
  onClick,
  locked = false,
  size = 'default',
  stacked = false,
  className,
}: {
  action: CleanupAction;
  onClick: () => void;
  locked?: boolean;
  size?: 'default' | 'lg' | 'sm';
  stacked?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('results');
  const Icon = ACTION_ICONS[action];
  const style = action === 'later' ? null : MARK_STYLES[action];
  const label = t(ACTION_LABEL_KEYS[action]);
  const iconClass = cn(locked ? 'opacity-60' : (style?.icon ?? 'text-muted-foreground'));

  return (
    <WrapButton
      type="button"
      variant="outline"
      size={size}
      onClick={onClick}
      data-answer={action}
      data-locked={locked || undefined}
      aria-label={locked ? `${label} — ${t('cleanup.returnSheet.lockedHint')}` : undefined}
      className={cn(
        'text-foreground',
        stacked && 'flex-col gap-1 py-2',
        locked
          ? 'pro-outline pro-run-twice border-[1.5px] text-muted-foreground shadow-none'
          : (style?.button ?? 'bg-card'),
        className
      )}
    >
      {stacked ? (
        <>
          <Icon aria-hidden="true" className={iconClass} />
          {label}
        </>
      ) : (
        <InlineIconLabel icon={<Icon aria-hidden="true" className={iconClass} />}>
          {label}
        </InlineIconLabel>
      )}
      {locked && <span className="pro-mark size-4" aria-hidden="true" />}
    </WrapButton>
  );
}
