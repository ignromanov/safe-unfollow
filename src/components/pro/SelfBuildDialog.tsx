import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { NewTabHint } from '@/components/NewTabHint';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { WrapButton } from '@/components/ui/wrap-button';
import { SITE_URL } from '@/config/entity';
import { useEdition } from '@/hooks/useEdition';

import { OfficialVersionLink } from './OfficialVersionLink';

/**
 * What every request for Pro ends in when the build has no checkout: what is open here and why,
 * never a sale that cannot complete.
 */
export function SelfBuildDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation('common');
  const isLocal = useEdition() === 'local';
  return (
    <ExportSheet open onOpenChange={onOpenChange}>
      <DialogHeader className="gap-1.5 pe-8 text-start">
        <DialogTitle className="font-display text-xl leading-7 font-extrabold">
          {t(isLocal ? 'selfBuild.title' : 'selfBuild.limitedTitle')}
        </DialogTitle>
        <DialogDescription>
          {t(isLocal ? 'selfBuild.body' : 'selfBuild.limitedBody')}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        {isLocal ? (
          <WrapButton asChild size="lg" variant="outline">
            <a href={SITE_URL} target="_blank" rel="noopener noreferrer">
              {t('selfBuild.officialSite')}
              <NewTabHint />
            </a>
          </WrapButton>
        ) : (
          <OfficialVersionLink />
        )}
        <WrapButton asChild size="lg" variant="ghost">
          <a href={__SOURCE_URL__} target="_blank" rel="noopener noreferrer">
            {t('footer.viewSource')}
            <NewTabHint />
          </a>
        </WrapButton>
      </div>
    </ExportSheet>
  );
}
