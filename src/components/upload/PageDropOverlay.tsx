import { Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Shown while a file is dragged over a page whose upload control is a button. Decoration only:
 * dropping is a pointer gesture, and the button stays the way in for everyone else.
 */
export function PageDropOverlay() {
  const { t } = useTranslation('upload');

  return (
    <div
      data-page-drop-overlay
      aria-hidden="true"
      // pointer-events-none: the drag events must keep reaching the window under it.
      className="pointer-events-none fixed inset-0 z-50 bg-background/85 p-6 backdrop-blur-sm"
    >
      <div className="flex h-full flex-col items-center justify-center gap-4 rounded-4xl border-4 border-dashed border-primary px-6 text-center">
        {/* The drop area's own drag-over look, so the two read as one target. */}
        <div className="mb-4 flex size-24 items-center justify-center rounded-3xl bg-primary text-primary-foreground motion-safe:rotate-12">
          <Upload size={48} aria-hidden="true" />
        </div>
        <p className="font-display text-3xl font-bold text-foreground md:text-4xl">
          {t('zone.dropHere')}
        </p>
        <p className="text-base font-medium text-muted-foreground md:text-lg">
          {t('zone.privacyMicro')}
        </p>
      </div>
    </div>
  );
}
