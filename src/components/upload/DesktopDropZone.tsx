import type React from 'react';
import { Loader2, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { POINTER_ONLY, TOUCH_ONLY } from '@/components/guide/ExportPath';
import { FILE_INPUT_ID } from './FileButton';

export type DragValidation = 'none' | 'valid' | 'invalid';

interface DesktopDropZoneProps {
  isProcessing: boolean;
  isDragOver: boolean;
  dragValidation: DragValidation;
  dragBorderClass: string;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
}

/** Desktop: full drag-and-drop zone with validation feedback */
export function DesktopDropZone({
  isProcessing,
  isDragOver,
  dragValidation,
  dragBorderClass,
  onFileInput,
  onDrop,
  onDragOver,
  onDragLeave,
}: DesktopDropZoneProps) {
  const { t } = useTranslation('upload');

  return (
    <label
      htmlFor={FILE_INPUT_ID}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      className={`
        group relative flex cursor-pointer flex-col items-center justify-center rounded-4xl border-4 border-dashed p-8 transition-all duration-500
        focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2
        aspect-video
        ${dragBorderClass}
      `}
    >
      <input
        id={FILE_INPUT_ID}
        type="file"
        accept=".zip"
        onChange={onFileInput}
        className="sr-only"
        disabled={isProcessing}
        aria-label={t('zone.ariaLabel')}
      />

      {isProcessing ? (
        <div className="animate-in fade-in w-full text-center">
          <Loader2
            className="mx-auto mb-6 h-16 w-16 animate-spin text-primary-strong"
            aria-hidden="true"
          />
          <h3 className="font-display text-2xl font-bold text-foreground md:text-3xl">
            {t('zone.processing')}
          </h3>
          <p className="font-medium text-muted-foreground">{t('zone.processingHint')}</p>
        </div>
      ) : (
        <div className="text-center">
          {/* Drag validation warning */}
          {isDragOver && dragValidation === 'invalid' && (
            <p className="mb-4 text-sm font-bold text-amber-600 dark:text-amber-400">
              {t('zone.notZipWarning', {
                defaultValue: 'This does not look like a .zip file',
              })}
            </p>
          )}

          {/* Icon */}
          <div
            className={`
              mx-auto mb-8 flex h-16 w-16 items-center justify-center rounded-3xl transition-all duration-500
              md:h-24 md:w-24
              ${
                isDragOver
                  ? 'rotate-12 bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground group-hover:rotate-6 group-hover:bg-primary group-hover:text-primary-foreground'
              }
            `}
          >
            <Upload size={36} className="md:size-12" aria-hidden="true" />
          </div>

          {/* Upload prompt */}
          <h3 className="mb-4 font-display text-xl font-bold text-foreground md:text-4xl">
            {t('zone.dropHere')}
          </h3>
          {/* Prerendered before the device is known, and read on a tablet too: CSS picks the verb. */}
          <p
            className={`mx-auto mb-8 max-w-sm text-sm font-medium text-muted-foreground md:text-lg ${POINTER_ONLY}`}
          >
            {t('zone.orBrowse')}
          </p>
          <p
            className={`mx-auto mb-8 max-w-sm text-sm font-medium text-muted-foreground md:text-lg ${TOUCH_ONLY}`}
          >
            {t('zone.tapToSelect')}
          </p>
        </div>
      )}
    </label>
  );
}
