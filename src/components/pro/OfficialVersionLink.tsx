import { useTranslation } from 'react-i18next';

import { NewTabHint } from '@/components/NewTabHint';
import { WrapButton } from '@/components/ui/wrap-button';
import { SITE_URL } from '@/config/entity';

/** Stands where a build without keys would otherwise sell Pro: the way to the full version. */
export function OfficialVersionLink({
  variant,
  className,
}: {
  variant?: 'outline';
  className?: string;
}) {
  const { t } = useTranslation('common');
  return (
    <WrapButton asChild size="lg" variant={variant} className={className}>
      <a href={SITE_URL} target="_blank" rel="noopener noreferrer">
        {t('selfBuild.fullVersion')}
        <NewTabHint />
      </a>
    </WrapButton>
  );
}
