import type React from 'react';
import { Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { FileButton } from './FileButton';

interface TouchUploadZoneProps {
  isProcessing: boolean;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

/** Mobile/touch: prominent tap-to-select button that becomes its own progress indicator */
export function TouchUploadZone({ isProcessing, onFileInput }: TouchUploadZoneProps) {
  const { t } = useTranslation('upload');

  return (
    // min-h-24 is the height the idle label already occupies at 390px in the long locales (two
    // lines of text-lg inside py-5). Pinning it keeps the box the same size when the label
    // collapses to the one-line busy string, so the offer below the button does not jump.
    <FileButton
      isProcessing={isProcessing}
      onFileInput={onFileInput}
      className="min-h-24 gap-3 rounded-2xl px-6 py-5 text-lg"
    >
      <Smartphone size={24} className="shrink-0" aria-hidden="true" />
      <span>{t('zone.tapToSelect', { defaultValue: 'Tap to select your ZIP file' })}</span>
    </FileButton>
  );
}
