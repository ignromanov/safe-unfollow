import { UploadWaitingState } from '@/components/upload/UploadWaitingState';
import { SITE_URL } from '@/config/entity';
import type { ExportRequestFlow } from '@/hooks/useExportRequest';
import { useLanguagePrefix } from '@/hooks/useLanguagePrefix';

interface RequestBlockProps {
  request: ExportRequestFlow;
  isProcessing: boolean;
  isTouch: boolean;
  onUploadNow: () => void;
  onShowSteps: () => void;
}

/** Decides whether the waiting block stands on the page. */
export function RequestBlock({ request, isProcessing, isTouch, ...actions }: RequestBlockProps) {
  // Built from the language and not from `location`, which may carry utm parameters.
  const uploadUrl = `${SITE_URL}${useLanguagePrefix()}/upload`;

  if (request.block === 'none' || isProcessing) return null;

  return (
    <UploadWaitingState
      // Called up again while it stands here: a new mount scrolls to it again.
      key={request.calls}
      variant={request.block}
      uploadUrl={uploadUrl}
      isTouch={isTouch}
      onHide={request.hide}
      {...actions}
    />
  );
}
