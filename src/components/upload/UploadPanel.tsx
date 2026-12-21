import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, CircleHelp, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PathChevron } from '@/components/guide/ExportPath';
import { NewTabHint } from '@/components/NewTabHint';
import { ACCOUNTS_CENTER_URL, INSTAGRAM_APP_URL } from '@/config/export-steps';
import { analytics } from '@/lib/analytics';
import { openCalendarReminder } from '@/lib/calendar-reminder';
import { shareUploadLink, type ShareResult } from '@/lib/share-link';
import type { LinkType } from '@/lib/stats/constants';
import { cn } from '@/lib/utils';

/**
 * `fresh`: nothing on file, the reader may hold the ZIP or not. `waiting`: asked Instagram in this
 * visit. `returned`: asked on an earlier visit, so the file may be ready.
 */
export type PanelVariant = 'fresh' | 'waiting' | 'returned';

interface UploadPanelProps {
  variant: PanelVariant;
  /**
   * Storage has been read. Before that (the prerendered HTML, and the first client render that has
   * to match it) the panel carries both the fresh and the returned variant, and CSS shows one.
   */
  isResolved: boolean;
  /** Grows each time the waiting variant is called up; each call brings it into view if needed. */
  calls: number;
  uploadUrl: string;
  isTouch: boolean;
  /** A file is being read. The panel keeps its head and the control, which shows the progress. */
  isProcessing: boolean;
  /** The page's file control: the one file input, and Cancel while a read runs. */
  control: ReactNode;
  /** "Show the steps again", for a reader who has asked Instagram. */
  onShowSteps: () => void;
  /** "No ZIP yet?", for a reader who has not. */
  onOpenGuide: () => void;
}

/**
 * The two gates the head script's mark on <html> drives (`REQUESTED_CLASS`, set before the first
 * paint). Literal, not built from the constant: Tailwind finds classes by reading the source.
 */
export const FRESH_ONLY = '[.su-export-requested_&]:hidden';
export const RETURNED_ONLY = 'hidden [.su-export-requested_&]:flex';

/** What may sit above the panel when it scrolls into view: the sticky site header. */
const HEADER_PX = 64;

const BUTTON_CLASS =
  'inline-flex min-h-12 w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-2xl px-6 py-3 text-center text-sm font-bold transition-transform active:scale-95';
const FILLED_CLASS = cn(BUTTON_CLASS, 'bg-primary text-primary-foreground shadow-lg');
const TEXT_CLASS =
  'inline-flex min-h-11 cursor-pointer touch-manipulation items-center justify-center px-2 text-center text-xs font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80';

// The tiles and the line of the guide's steps (`ExportSteps`), so the way back reads as the same path.
const TILE_CLASS =
  'relative z-[1] flex size-7 shrink-0 items-center justify-center rounded-[10px] border-2 border-primary bg-card text-sm font-black text-primary-strong';
const LINE_CLASS =
  'not-last:before:absolute not-last:before:start-[13px] not-last:before:top-7 not-last:before:-bottom-6 not-last:before:w-0.5 not-last:before:bg-border';

/** Bold segments that wrap whole, joined by blue chevrons. */
function Segments({ parts }: { parts: string[] }) {
  return (
    <p className="pt-1 font-semibold leading-5">
      {parts.map((part, index) => (
        <span key={index} className="inline-block">
          <span>{part}</span>
          {index < parts.length - 1 && (
            <span className="mx-1">
              <PathChevron />
            </span>
          )}{' '}
        </span>
      ))}
    </p>
  );
}

function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <li className={cn('relative flex gap-3', LINE_CLASS)}>
      <span className={TILE_CLASS}>{number}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

/** Where the file is once Instagram has made it, and how it gets here. */
function ReturnSteps({ isTouch }: { isTouch: boolean }) {
  const { t } = useTranslation(['upload', 'wizard']);
  const link: { href: string; label: string; type: LinkType } = isTouch
    ? {
        href: INSTAGRAM_APP_URL,
        label: t('wizard:guide.openInstagram'),
        type: 'instagram_download',
      }
    : { href: ACCOUNTS_CENTER_URL, label: t('wizard:guide.openMeta'), type: 'meta_download' };

  return (
    <ol className="flex flex-col gap-2 text-sm text-foreground">
      <Step number={1}>
        <p className="pt-1 text-[13px] leading-snug text-muted-foreground">
          {t('request.samePlace')}
        </p>
        <Segments parts={[t('wizard:guide.path.export'), t('request.availableDownloads')]} />
        {/* Not the guide's `onMetaLink`: this reader has already requested the file, so coming
            back from Instagram must not ask them whether they did. */}
        <a
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => analytics.linkClick(link.type)}
          className="inline-flex min-h-11 cursor-pointer touch-manipulation items-center gap-1.5 text-[13px] font-bold text-primary-strong hover:text-primary-strong/80"
        >
          {link.label}
          <ExternalLink size={15} className="shrink-0" aria-hidden="true" />
          <NewTabHint />
        </a>
      </Step>
      <Step number={2}>
        <Segments parts={[t('request.download'), t('request.downloadAgain')]} />
        <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
          {t('request.password')}
        </p>
      </Step>
      <Step number={3}>
        <p className="pt-1 font-semibold leading-5">
          {t(isTouch ? 'request.saveZip' : 'request.uploadZip')}
        </p>
      </Step>
    </ol>
  );
}

/** iPhone hides the ZIP in a folder nobody looks in. Folded: most readers find it. */
function FindFileHint() {
  const { t } = useTranslation('upload');
  return (
    <details className="group mt-1.5">
      <summary className="flex min-h-11 cursor-pointer touch-manipulation list-none items-center gap-2 text-[13px] font-semibold [&::-webkit-details-marker]:hidden">
        <CircleHelp size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <span>{t('request.findFileToggle')}</span>
        <ChevronDown
          size={16}
          className="ms-auto shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <p className="pb-1 text-[13px] leading-snug text-muted-foreground">{t('request.findFile')}</p>
    </details>
  );
}

const HEADS = {
  fresh: { pip: '/pip-start.webp', title: 'panel.title', note: 'panel.note' },
  waiting: { pip: '/pip-waiting.webp', title: 'request.title', note: 'request.duration' },
  returned: {
    pip: '/pip-ready.webp',
    title: 'request.titleReturned',
    note: 'request.returnedNote',
  },
} as const;

function Head({ variant, className }: { variant: PanelVariant; className?: string }) {
  const { t } = useTranslation('upload');
  const head = HEADS[variant];
  return (
    <div className={cn('flex items-center gap-3.5', className)}>
      <img
        src={head.pip}
        alt=""
        width={88}
        height={88}
        decoding="async"
        className="-my-1.5 -ms-2 size-22 shrink-0"
      />
      <div className="min-w-0">
        {/* h2: the page's h1 stands above, the guide's h2 beside or below. */}
        <h2 className="font-display text-[19px] font-bold leading-tight text-balance text-foreground">
          {t(head.title)}
        </h2>
        <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{t(head.note)}</p>
      </div>
    </div>
  );
}

/** Below the control for a reader with no request on file: the way to get the ZIP. */
function FreshBody({ onOpenGuide, className }: { onOpenGuide: () => void; className?: string }) {
  const { t } = useTranslation('upload');
  return (
    <div className={cn('mt-2 flex justify-center', className)}>
      <button type="button" onClick={onOpenGuide} className={TEXT_CLASS}>
        {t('panel.noFile')}
      </button>
    </div>
  );
}

/** Below the control for a reader who has asked Instagram: the way back to the file. */
function ReturnBody({
  variant,
  isTouch,
  onShowSteps,
  className,
}: {
  variant: 'waiting' | 'returned';
  isTouch: boolean;
  onShowSteps: () => void;
  className?: string;
}) {
  const { t } = useTranslation('upload');
  return (
    <div className={cn('flex flex-col', className)}>
      <ReturnSteps isTouch={isTouch} />
      {isTouch && <FindFileHint />}

      <div className="mt-2 flex flex-wrap justify-center gap-x-2">
        <button type="button" onClick={onShowSteps} className={TEXT_CLASS}>
          {t('request.showSteps')}
        </button>
        {variant === 'waiting' && (
          <button
            type="button"
            onClick={() =>
              openCalendarReminder(t('request.reminderTitle'), t('request.reminderDetails'))
            }
            className={TEXT_CLASS}
          >
            {t('request.remind')}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The page's one upload panel, in every state: the same card, the same place, the same control.
 * Only the head and what sits under the control change. A card on the page and not a dialog: it
 * must never stand between a reader who has the file and the picker.
 */
export function UploadPanel({
  variant,
  isResolved,
  calls,
  uploadUrl,
  isTouch,
  isProcessing,
  control,
  onShowSteps,
  onOpenGuide,
}: UploadPanelProps) {
  const { t } = useTranslation('upload');
  const [sent, setSent] = useState<ShareResult | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  // Asking for the file is over for anyone else, and nothing but the read matters during one.
  const offersLink = isResolved && variant === 'waiting' && !isProcessing;

  // The waiting variant appears as the answer to a tap. From the guide's dialog the panel is
  // already on screen and stays put; from a link far down a phone page it is brought into view.
  useEffect(() => {
    const section = sectionRef.current;
    if (variant !== 'waiting' || !section) return;
    const { top } = section.getBoundingClientRect();
    if (top < HEADER_PX || top > window.innerHeight / 2) section.scrollIntoView({ block: 'start' });
  }, [variant, calls]);

  const sendLink = async () => {
    const result = await shareUploadLink(uploadUrl, isTouch);
    setSent(result);
    if (result === 'shared') analytics.uploadLinkSend('share');
    if (result === 'copied') analytics.uploadLinkSend('copy');
  };

  return (
    <section
      ref={sectionRef}
      // The margin keeps the sticky site header off the title when the panel scrolls into view.
      className="flex scroll-mt-24 flex-col rounded-3xl border border-border bg-card p-4.5 shadow-xs"
    >
      {isResolved ? (
        <Head variant={variant} />
      ) : (
        <>
          <Head variant="fresh" className={FRESH_ONLY} />
          <Head variant="returned" className={RETURNED_ONLY} />
        </>
      )}

      {/* One wrapper in every state, so the control keeps its place in the tree when a read starts:
          the button that was pressed is the one that turns into progress. */}
      <div
        className={cn(
          'mt-4 flex flex-col gap-2',
          !isProcessing && isResolved && variant === 'returned' && 'mb-4.5',
          !isProcessing && !isResolved && '[.su-export-requested_&]:mb-4.5'
        )}
      >
        {offersLink && (
          <>
            <button type="button" onClick={() => void sendLink()} className={FILLED_CLASS}>
              {t('request.sendLink')}
            </button>
            <p role="status" className="text-center text-xs text-muted-foreground empty:-mt-2">
              {sent === 'copied' && t('request.linkCopied')}
              {sent === 'failed' && <bdi className="select-all">{uploadUrl}</bdi>}
            </p>
          </>
        )}
        {control}
      </div>
      {offersLink && <hr className="mt-4.5 mb-4 border-border" />}

      {/* While a file is read the rest folds away: the one thing happening is the read. */}
      {!isProcessing && (
        <PanelBody {...{ variant, isResolved, isTouch, onShowSteps, onOpenGuide }} />
      )}
    </section>
  );
}

function PanelBody({
  variant,
  isResolved,
  isTouch,
  onShowSteps,
  onOpenGuide,
}: Pick<UploadPanelProps, 'variant' | 'isResolved' | 'isTouch' | 'onShowSteps' | 'onOpenGuide'>) {
  if (!isResolved) {
    return (
      <>
        <FreshBody onOpenGuide={onOpenGuide} className={FRESH_ONLY} />
        <ReturnBody
          variant="returned"
          isTouch={isTouch}
          onShowSteps={onShowSteps}
          className={RETURNED_ONLY}
        />
      </>
    );
  }
  if (variant === 'fresh') return <FreshBody onOpenGuide={onOpenGuide} />;
  return <ReturnBody variant={variant} isTouch={isTouch} onShowSteps={onShowSteps} />;
}
