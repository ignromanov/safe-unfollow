import type React from 'react';
import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The page has one file input in every state, so one id. */
export const FILE_INPUT_ID = 'upload-file-input';

const FILLED = 'bg-primary text-primary-foreground shadow-lg';
const BORDERED = 'border border-border bg-card text-foreground shadow-xs hover:bg-accent';

interface FileButtonProps {
  isProcessing: boolean;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Size and shape, kept across both states so nothing below moves when a read starts. */
  className: string;
  /** The idle look. A read always shows filled: the progress sweep is drawn for that ground. */
  look?: 'filled' | 'bordered';
  /** The idle label. */
  children: ReactNode;
}

/**
 * The file picker as a button that becomes its own progress indicator. It renders the page's only
 * file input, so whichever surface shows it is the one place a file is picked and a read reported.
 */
export function FileButton({
  isProcessing,
  onFileInput,
  className,
  look = 'filled',
  children,
}: FileButtonProps) {
  const { t } = useTranslation('upload');

  return (
    <>
      {/* Before the label, as its peer: the input is visually hidden, so the label shows its focus. */}
      <input
        id={FILE_INPUT_ID}
        type="file"
        accept=".zip"
        onChange={onFileInput}
        className="peer sr-only"
        disabled={isProcessing}
        aria-label={t('zone.ariaLabel')}
      />
      <label
        htmlFor={FILE_INPUT_ID}
        aria-busy={isProcessing}
        className={`relative flex w-full touch-manipulation items-center justify-center overflow-hidden text-center font-bold transition-transform peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background ${className} ${
          isProcessing || look === 'filled' ? FILLED : BORDERED
        } ${isProcessing ? 'pointer-events-none' : 'cursor-pointer active:scale-95'}`}
      >
        {/* Every string sits in its own <span>. A bare text node here is what Chrome's page
            translator replaces with <font>, and the next state switch then hands React a node
            that is no longer in the label: insertBefore throws and the ErrorBoundary takes /upload. */}
        {isProcessing ? (
          <>
            <Loader2 className="size-[1.3em] shrink-0 animate-spin" aria-hidden="true" />
            <span>{t('zone.processing')}</span>
            {/* Indeterminate on purpose: parsing emits no progress events, so a filling bar
                would be inventing a number. This only says "still working". */}
            <span
              className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-primary-foreground/15"
              aria-hidden="true"
            >
              <span className="block h-full w-2/5 animate-upload-sweep rounded-full bg-primary-foreground/55" />
            </span>
          </>
        ) : (
          children
        )}
      </label>
    </>
  );
}
