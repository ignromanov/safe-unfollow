import type { ReactNode } from 'react';

import { UploadWaitingState } from '@/components/upload/UploadWaitingState';
import { SITE_URL } from '@/config/entity';
import type { ExportRequestFlow } from '@/hooks/useExportRequest';
import { useLanguagePrefix } from '@/hooks/useLanguagePrefix';

interface RequestBlockProps {
  request: ExportRequestFlow;
  isProcessing: boolean;
  isTouch: boolean;
  /** The page's file control. While the block stands it lives here and nowhere else. */
  control: ReactNode;
  onShowSteps: () => void;
}

/** Decides whether the waiting block stands on the page. */
export function RequestBlock({
  request,
  isProcessing,
  isTouch,
  control,
  onShowSteps,
}: RequestBlockProps) {
  // Built from the language and not from `location`, which may carry utm parameters.
  const uploadUrl = `${SITE_URL}${useLanguagePrefix()}/upload`;

  // Not hidden while a file is read: the read was started from the button in it, and the
  // progress shows on that same button.
  if (request.block === 'none') return null;

  return (
    <UploadWaitingState
      // Called up again while it stands here: a new mount scrolls to it again.
      key={request.calls}
      variant={request.block}
      uploadUrl={uploadUrl}
      isTouch={isTouch}
      isProcessing={isProcessing}
      control={control}
      onHide={request.hide}
      onShowSteps={onShowSteps}
    />
  );
}
