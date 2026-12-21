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

interface UploadWaitingStateProps {
  /** `returned`: the request was made on an earlier visit, so the file may be ready. */
  variant: 'waiting' | 'returned';
  uploadUrl: string;
  isTouch: boolean;
  /** A file is being read. The block keeps its head and the control, which shows the progress. */
  isProcessing: boolean;
  /** The page's file control: the one file input, and Cancel while a read runs. */
  control: ReactNode;
  onShowSteps: () => void;
  onHide: () => void;
}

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

/**
 * Where the file will appear and how to get it back here. A block on the page and not a dialog:
 * it must never stand between a reader who has the file and the picker.
 */
export function UploadWaitingState({
  variant,
  uploadUrl,
  isTouch,
  isProcessing,
  control,
  onShowSteps,
  onHide,
}: UploadWaitingStateProps) {
  const { t } = useTranslation('upload');
  const [sent, setSent] = useState<ShareResult | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const isReturned = variant === 'returned';
  // Asking for the file is over for a returner, and nothing but the read matters during one.
  const offersLink = !isReturned && !isProcessing;

  // This variant appears as the answer to a tap, and on a phone the tapped link sits far below
  // it. A returner did not ask for the block, so their page stays where it is.
  useEffect(() => {
    if (!isReturned) sectionRef.current?.scrollIntoView({ block: 'start' });
  }, [isReturned]);

  const sendLink = async () => {
    const result = await shareUploadLink(uploadUrl, isTouch);
    setSent(result);
    if (result === 'shared') analytics.uploadLinkSend('share');
    if (result === 'copied') analytics.uploadLinkSend('copy');
  };

  return (
    <section
      ref={sectionRef}
      // The margin keeps the sticky site header off the title when the block scrolls into view.
      className="flex scroll-mt-24 flex-col rounded-3xl border border-border bg-card p-4.5 shadow-xs"
    >
      <div className="flex items-center gap-3.5">
        <img
          src={isReturned ? '/pip-ready.webp' : '/pip-waiting.webp'}
          alt=""
          width={88}
          height={88}
          decoding="async"
          className="-my-1.5 -ms-2 size-22 shrink-0"
        />
        <div className="min-w-0">
          {/* h2: the page's h1 stands above, the steps' h2 below. */}
          <h2 className="font-display text-[19px] font-bold leading-tight text-balance text-foreground">
            {t(isReturned ? 'request.titleReturned' : 'request.title')}
          </h2>
          <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
            {t(isReturned ? 'request.returnedNote' : 'request.duration')}
          </p>
        </div>
      </div>

      {/* One wrapper in every state, so the control keeps its place in the tree when a read starts:
          the button that was pressed is the one that turns into progress. */}
      <div className={cn('mt-4 flex flex-col gap-2', isReturned && !isProcessing && 'mb-4.5')}>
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
        <>
          <ReturnSteps isTouch={isTouch} />
          {isTouch && <FindFileHint />}

          <div className="mt-2 flex flex-wrap justify-center gap-x-2">
            <button type="button" onClick={onShowSteps} className={TEXT_CLASS}>
              {t('request.showSteps')}
            </button>
            {isReturned ? (
              <button type="button" onClick={onHide} className={TEXT_CLASS}>
                {t('request.hide')}
              </button>
            ) : (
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
        </>
      )}
    </section>
  );
}
